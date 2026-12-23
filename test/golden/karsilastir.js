// Beklenen alanların hepsi çıktıda aynı değerle var mı? (Fazladan alan serbest; liste maddeleri metniyle karşılaştırılır.)
export function matches(want, got) {
  if (Array.isArray(want)) return Array.isArray(got) && want.length === got.length && want.every((w, i) => matches(w, typeof w === 'string' && got[i]?.t !== undefined ? got[i].t : got[i]));
  if (want && typeof want === 'object') return !!got && Object.entries(want).every(([k, v]) => matches(v, got[k]));
  return want === got;
}
