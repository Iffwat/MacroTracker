// Resting energy: Mifflin-St Jeor equation, for adults. Activity factors are the usual ones used with it.
const ACTIVITY = { sitting: 1.2, light: 1.375, moderate: 1.55, hard: 1.725 };
const AIM = { lose: 0.85, keep: 1, gain: 1.1 };
const LOWEST = { male: 1500, female: 1200 };
const PROTEIN_PER_KG = 1.6;
const PROTEIN_MAX_SHARE = 0.35;
const FAT_SHARE = 0.3;

/** Suggested daily goals, or null while an answer is missing or out of range. */
export function suggestGoals({ sex, age, weight, height, activity, aim }) {
    const inRange = age >= 18 && age <= 100 && weight >= 30 && weight <= 300 && height >= 120 && height <= 230;
    if (!inRange || !LOWEST[sex] || !ACTIVITY[activity] || !AIM[aim]) return null;

    const resting = 10 * weight + 6.25 * height - 5 * age + (sex === 'male' ? 5 : -161);
    const underweight = weight / (height / 100) ** 2 < 18.5;
    const keep = resting * ACTIVITY[activity];
    let target = keep * AIM[aim];
    let note = '';
    if (aim === 'lose' && underweight) {
        target = keep;
        note = 'Your weight is already low for your height, so this keeps your weight steady instead of lowering it.';
    } else if (aim === 'lose' && target < LOWEST[sex]) {
        target = LOWEST[sex];
        note = `Kept at ${LOWEST[sex]} kcal. Ask a doctor or dietitian before eating less than this.`;
    }

    const calories = Math.round(target / 10) * 10;
    const protein = Math.round(Math.min(weight * PROTEIN_PER_KG, (calories * PROTEIN_MAX_SHARE) / 4));
    const fat = Math.round((calories * FAT_SHARE) / 9);
    return { calories, protein, carbs: Math.round((calories - protein * 4 - fat * 9) / 4), fat, note };
}
