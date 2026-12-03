import { descriptor, presentationLabel } from "./catalog";
import { mexicoDay } from "./time";
import type { Medication, PublicQuestion, QuizMode, QuestionType } from "./types";

export interface InternalQuestion extends PublicQuestion {
  correct: number;
  explanation: string;
}

interface Pools {
  keys: string[];
  descriptors: string[];
  presentations: string[];
  concentrations: string[];
  descriptorCounts: Map<string, number>;
}

const STANDARD_TYPES: QuestionType[] = ["producto_clave", "clave_producto"];
const EXPERT_TYPES: QuestionType[] = ["clave_presentacion", "clave_concentracion"];

const TYPE_META: Record<QuestionType, string> = {
  producto_clave: "Producto → clave",
  clave_producto: "Clave → producto",
  clave_presentacion: "Clave → presentación",
  clave_concentracion: "Clave → concentración",
};

function hashSeed(text: string): number {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rng: () => number = Math.random): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

function buildPools(meds: Medication[]): Pools {
  const descriptorCounts = new Map<string, number>();
  for (const med of meds) descriptorCounts.set(descriptor(med), (descriptorCounts.get(descriptor(med)) ?? 0) + 1);
  const unique = (values: string[]) => Array.from(new Set(values.filter(Boolean)));
  return {
    keys: unique(meds.map((med) => med.clave)),
    descriptors: unique(meds.map((med) => descriptor(med))),
    presentations: unique(meds.filter((med) => med.presentacion).map((med) => presentationLabel(med))),
    concentrations: unique(meds.filter((med) => med.concentracion && !med.concentracion.toLowerCase().startsWith("no aplica")).map((med) => med.concentracion)),
    descriptorCounts,
  };
}

function optionsWithDistractors(correct: string, pool: string[], rng: () => number): { options: string[]; correctIndex: number } | null {
  const seen = new Set([normalize(correct)]);
  const distractors: string[] = [];
  for (const option of shuffle(pool, rng)) {
    if (distractors.length >= 3) break;
    if (seen.has(normalize(option))) continue;
    seen.add(normalize(option));
    distractors.push(option);
  }
  if (distractors.length < 3) return null;
  const options = shuffle([correct, ...distractors], rng);
  return { options, correctIndex: options.indexOf(correct) };
}

function makeQuestion(med: Medication, type: QuestionType, pools: Pools, rng: () => number): InternalQuestion | null {
  let correct: string;
  let pool: string[];
  let prompt: string;
  let context: string;
  let contextKind: "clave" | "ficha";
  let explanation: string;

  if (type === "producto_clave") {
    if (pools.keys.length < 4) return null;
    const descriptorText = descriptor(med);
    if ((pools.descriptorCounts.get(descriptorText) ?? 0) > 1) return null;
    correct = med.clave;
    pool = pools.keys;
    prompt = "¿Cuál es la clave de este producto?";
    context = descriptorText;
    contextKind = "ficha";
    explanation = `${descriptorText}. La clave correcta es ${med.clave}.`;
  } else if (type === "clave_producto") {
    if (pools.descriptors.length < 4) return null;
    const descriptorText = descriptor(med);
    if ((pools.descriptorCounts.get(descriptorText) ?? 0) > 1) return null;
    correct = descriptorText;
    pool = pools.descriptors;
    prompt = "¿Qué producto corresponde a esta clave?";
    context = med.clave;
    contextKind = "clave";
    explanation = `La clave ${med.clave} corresponde a ${descriptorText}.`;
  } else if (type === "clave_presentacion") {
    if (!med.presentacion || pools.presentations.length < 4) return null;
    correct = presentationLabel(med);
    pool = pools.presentations;
    prompt = "¿Qué presentación y cantidad corresponden a esta clave?";
    context = med.clave;
    contextKind = "clave";
    explanation = `La clave ${med.clave} corresponde a ${descriptor(med)}.`;
  } else {
    if (!med.concentracion || med.concentracion.toLowerCase().startsWith("no aplica") || pools.concentrations.length < 4) return null;
    correct = med.concentracion;
    pool = pools.concentrations;
    prompt = "¿Qué concentración corresponde a esta clave?";
    context = med.clave;
    contextKind = "clave";
    explanation = `La clave ${med.clave} corresponde a ${descriptor(med)}.`;
  }

  const answer = optionsWithDistractors(correct, pool, rng);
  if (!answer) return null;
  return {
    idx: 0,
    type,
    eyebrow: TYPE_META[type],
    prompt,
    context,
    contextKind,
    options: answer.options,
    correct: answer.correctIndex,
    medId: med.id,
    explanation,
  };
}

function weightedOrder(meds: Medication[], rng: () => number, weighted: boolean): Medication[] {
  const remaining = [...meds];
  const result: Medication[] = [];
  while (remaining.length) {
    let total = 0;
    const weights = remaining.map((med) => {
      let weight = 1;
      if (weighted) {
        if (med.progress.due && med.progress.status !== "nuevo") weight += 6;
        if (med.progress.errors > 0) weight += Math.min(5, med.progress.errors);
        if (med.progress.status === "nuevo") weight += 2;
        if (med.progress.status === "dominado") weight = Math.max(0.25, weight - 0.5);
      }
      total += weight;
      return weight;
    });
    let target = rng() * total;
    let index = 0;
    for (; index < remaining.length; index++) {
      target -= weights[index];
      if (target <= 0) break;
    }
    if (index >= remaining.length) index = remaining.length - 1;
    result.push(remaining[index]);
    remaining.splice(index, 1);
  }
  return result;
}

export interface GeneratedQuiz {
  questions: InternalQuestion[];
  seconds: number;
}

export function generateQuestions(meds: Medication[], mode: QuizMode, expert = false): GeneratedQuiz {
  const count = mode === "daily" ? 5 : mode === "timeattack" || mode === "survival" ? 30 : 10;
  const daily = mode === "daily";
  const isExpert = daily ? false : expert;
  const seed = daily ? hashSeed(`mediquiz-daily-${mexicoDay()}`) : Math.floor(Math.random() * 2 ** 32);
  const rng = daily ? mulberry32(seed) : Math.random;
  if (meds.length < 4) return { questions: [], seconds: mode === "timeattack" ? 60 : 0 };
  const pools = buildPools(meds);
  const ordered = daily ? shuffle(meds, rng) : weightedOrder(meds, rng, mode === "quiz" || mode === "timeattack" || mode === "survival");
  const baseTypes = isExpert ? EXPERT_TYPES : STANDARD_TYPES;
  const types = daily ? baseTypes : shuffle(baseTypes, rng);
  const questions: InternalQuestion[] = [];
  for (const med of ordered) {
    if (questions.length >= count) break;
    const preferred = types[questions.length % types.length];
    const typeOrder = [preferred, ...types.filter((type) => type !== preferred)];
    for (const type of typeOrder) {
      const question = makeQuestion(med, type, pools, rng);
      if (question) {
        question.idx = questions.length;
        questions.push(question);
        break;
      }
    }
  }
  return { questions, seconds: mode === "timeattack" ? 60 : 0 };
}

export function toPublicQuestion(question: InternalQuestion): PublicQuestion {
  const { correct: _correct, explanation: _explanation, ...rest } = question;
  return rest;
}
