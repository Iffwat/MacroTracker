import assert from 'node:assert/strict';
import { test } from 'node:test';
import { labelQuality, parseLabel, readPacketSize } from '../../resources/js/label-parser.js';

const check = (name, text, expected) => test(name, () => {
    const result = parseLabel(text);
    const actual = Object.fromEntries(Object.keys(expected).map((key) => [key, result[key]]));
    assert.deepEqual(actual, expected);
    const empty = Object.keys(result).filter((key) => result[key] === null);
    assert.deepEqual(result.missing, empty);
});

const values = (calories, protein, carbs, fat) => ({ calories, protein, carbs, fat });
const biscuit = { basis_amount: 100, unit: 'g', serving_size: 30, ...values(440, 8, 65.2, 16.3) };

check('bilingual two-column label, per 100 g first', `
MAKLUMAT PEMAKANAN / NUTRITION INFORMATION
Saiz Hidangan / Serving Size : 30 g
Hidangan setiap bungkusan / Servings per package : 6
                      Setiap 100 g    Setiap hidangan (30 g)
                      Per 100 g       Per serving (30 g)
Tenaga / Energy       440 kcal        132 kcal
                      1841 kJ         552 kJ
Protein / Protein     8.0 g           2.4 g
Karbohidrat / Carbohydrate  65.2 g    19.6 g
Jumlah gula / Total sugars  20.1 g    6.0 g
Jumlah lemak / Total fat    16.3 g    4.9 g
Lemak tepu / Saturated fat   7.5 g    2.3 g
Asid lemak trans / Trans fatty acid 0 g 0 g
Natrium / Sodium      320 mg          96 mg`, { ...biscuit, missing: [] });

check('per 100 g column on the right', `
Serving size: 30g
            Per Serving   Per 100g
Energy      132 kcal      440 kcal
Protein     2.4 g         8.0 g
Total Fat   4.9 g         16.3 g
- Saturated 2.3 g         7.5 g
Carbohydrate 19.6 g       65.2 g
- Sugars    6.0 g         20.1 g`, biscuit);

check('column order from headers alone when the serving size is unknown', `
          Per serving   Per 100 ml
Energy    94 kcal       47 kcal
Protein   2.0 g         1.0 g
Fat       1.0 g         0.5 g
Carbohydrate 19.0 g     9.5 g`,
{ basis_amount: 100, unit: 'ml', serving_size: null, ...values(47, 1, 9.5, 0.5) });

check('garbled column headers are settled by the serving size', `
Saiz Hidangan: 30 g
P r 1 0g    Pr srvng
Tenaga 132 kcal 440 kcal
Protein 2.4 g 8.0 g
Karbohidrat 19.6 g 65.2 g
Jumlah Lemak 4.9 g 16.3 g`, biscuit);

check('US label ignores % daily values', `
Nutrition Facts
8 servings per container
Serving size 2/3 cup (55g)
Amount per serving
Calories 230
% Daily Value*
Total Fat 8g 10%
Saturated Fat 1g 5%
Trans Fat 0g
Cholesterol 0mg 0%
Sodium 160mg 7%
Total Carbohydrate 37g 13%
Dietary Fiber 4g 14%
Total Sugars 12g
Includes 10g Added Sugars 20%
Protein 3g`, { basis_amount: 55, unit: 'g', serving_size: 55, ...values(230, 3, 37, 8) });

check('older US label with calories from fat', `
Serving Size 1 cup (228g)
Calories 250   Calories from Fat 110
Total Fat 12g 18%
Total Carbohydrate 31g 10%
Protein 5g`, { basis_amount: 228, ...values(250, 5, 31, 12) });

check('Malay only, per 100 ml', `
Maklumat Pemakanan Setiap 100 ml
Tenaga 47 kkal
Karbohidrat 11,5 g
Protein 0,3 g
Lemak 0 g
Gula 10,8 g`, { basis_amount: 100, unit: 'ml', serving_size: null, ...values(47, 0.3, 11.5, 0) });

check('sehidangan with a serving size in ml', `
Saiz hidangan : 1 kotak (250 ml)
Kandungan sehidangan
Kalori 160 kcal
Protein 8.0 g
Karbohidrat 12.3 g
Lemak 8.8 g`, { basis_amount: 250, unit: 'ml', serving_size: 250, ...values(160, 8, 12.3, 8.8) });

check('kJ is converted only without kcal', `
Per 100 g
Energy 1,841 kJ
Protein 8 g
Carbohydrate 65 g
Fat 16 g`, { basis_amount: 100, ...values(440, 8, 65, 16) });

check('kJ/kcal pairs', `
          per 100g      per 25g
Energy kJ/kcal 1850/442  463/111
Fat 20 g 5.0 g
of which saturates 9.0 g 2.3 g
Carbohydrate 58 g 14.5 g
of which sugars 22 g 5.5 g
Protein 7.6 g 1.9 g`, { basis_amount: 100, serving_size: 25, ...values(442, 7.6, 58, 20) });

check('units in the label column', `
              Per 100g  Per 30g
Energy (kJ)   1841 552
Energy (kcal) 440 132
Protein (g)   8.0 2.4
Carbohydrate (g) 65.2 19.6
Total fat (g) 16.3 4.9
Sodium (mg)   320 96`, biscuit);

check('bare energy is taken as kJ when the macros say so', `
Per 100 g
Energy 1841
Protein 8 g
Carbohydrate 65 g
Fat 16 g`, values(440, 8, 65, 16));

check('bare energy without enough evidence stays unknown', 'Per 100 g\nEnergy 1841\nProtein 8 g',
    { ...values(null, 8, null, null), missing: ['serving_size', 'calories', 'carbs', 'fat'] });

check('letters for digits and q for g', `
Per lOO g
Energy 44O kcaI
Protein l0.5 q
Carbohydrate 65.2q
Total Fat O.5 g`, { basis_amount: 100, ...values(440, 10.5, 65.2, 0.5) });

check('g read as a trailing 9', `
Serving size 2/3 cup (559)
Calories 230
Total Fat 89 10%
Saturated Fat 1g 5%
Sodium 160mg 7%
Total Carbohydrate 379 13%
Dietary Fiber 4g 14%
Total Sugars 12g
Protein 3g`, { basis_amount: 55, serving_size: 55, ...values(230, 3, 37, 8) });

check('g read as a separate 9', `
Per 100 g
Energy 380 kcal
Protein 8.5 9
Carbohydrate 70.0 g
Sugars 10.2 g
Fiber 2.0 g
Fat 7.29`, values(380, 8.5, 70, 7.2));

check('trailing 9 stays when no row shows a unit', `
Per 100 g
Calories 400
Protein 19
Carbohydrate 59
Fat 9`, values(400, 19, 59, 9));

check('labels and numbers on separate lines', `
Per 100 g
Tenaga /
Energy
440 kcal
1841 kJ
Protein
8.0 g
Karbohidrat /
Carbohydrate
65.2 g
Jumlah lemak
16.3 g
Lemak tepu
7.5 g`, { ...biscuit, serving_size: null });

check('sub-fats never stand in for total fat', `
Per 100 g
Energy 440 kcal
Protein 8.0 g
Carbohydrate 65.2 g
Lemak tepu 7.5 g
Lemak tak tepu 5.0 g
Monounsaturated
fat 3.0 g
Trans fat 0.1 g
Polyunsaturated fat 2.0 g`, { ...values(440, 8, 65.2, null), missing: ['serving_size', 'fat'] });

check('sugars and fibre never stand in for carbohydrate', `
Per 100 g
Energy 440 kcal
Total sugars 20 g
Dietary fibre 3 g
Protein 8 g
Fat 16 g`, values(440, 8, null, 16));

check('a lost cell in a two-column table is not guessed', `
Serving size 30 g
Per 100 g   Per serving
Energy 440 kcal 132 kcal
Protein 2.4 g
Carbohydrate 65.2 g 19.6 g
Fat 16.3 g 4.9 g`, values(440, null, 65.2, 16.3));

check('labels and numbers read as separate columns are not paired', `
Per 100 g
Energy
Protein
Fat
440 kcal
8.0 g
16.3 g`, values(null, null, null, null));

check('a lost decimal point is restored when weight and calories agree', `
Saiz Hidangan / Serving Size: 30 g (3 keping)
Setiap / Per 100 g Setiap Hidangan / Per Serving
Tenaga / Energy 440 kcal 132 kcal
1841 kJ 552 kJ
Protein / Protein 80g 24g
Jumlah Lemak / Total Fat 16.3 9g 49g
Karbohidrat / Carbohydrate 65.2 g 196g`, biscuit);

check('a lost decimal point without proof is discarded', `
Per 100 g
Protein 80 g
Carbohydrate 65.2 g
Fat 16.3 g`, values(null, null, 65.2, 16.3));

check('a lost point after a leading zero', `
Setiap 100 ml
Tenaga 47 kcal
Protein 03 g
Karbohidrat 11.5 g
Lemak 0 g`, values(47, 0.3, 11.5, 0));

check('impossible amounts are dropped', `
Per 100 g
Energy 4400 kcal
Protein 80 g
Carbohydrate 652 g
Fat 16.3 g`, values(null, 80, null, 16.3));

check('ingredient text is ignored', `
Ingredients: Wheat flour, vegetable fat, milk protein (3%), sugar, salt.
Contains 12 pieces
Nutrition Information per 100 g
Energy 440 kcal
Protein (N x 6.25) 8.0 g
Total Carbohydrate 65.2 g
Total Fat 16.3 g`, { ...biscuit, serving_size: null });

check('messy scan with noise and misspelt words', `
~ MAKLUMAT PEMAKANAN | NUTRITI0N INFORMATI0N _
Saiz Hidanqan / Servlng Size : 3O g (3 keping)
| Setiap / Per 1OOg | Setiap Hidangan / Per Serving
Tenaqa / Enerqy | 440 kkal (184l kJ) | 132 kkal (552 kJ) i
Pr0tein | 8.Og | 2.4g .
Karbohldrat / Carbohydrale | 65,2 g | 19,6 g
Jumiah Lemak / Total Fat | 16. 3 g | 4.9 q
Lemak Tepu / Saturaled Fat | 7.5g | 2.3g`, biscuit);

check('specks read as digits and a bracketed unit read as 9g', `
Serving size: 30 g
Per 100 g   Per serving
Energy 5 440 kcal 132 kcal
Protein 1 8.0 g 2.4 g
Carbohydrate (9g) 65.2 19.6
Fat (9) 16.3 4.9`, biscuit);

check('g read twice, on a label that prints one decimal', `
Per 100 g
Energy 226 kcal
Carbohydrate 35.8 g
Sugars 10.7 g
Protein 3:2g
Total Fat 7.89g`, values(226, 3.2, 35.8, 7.8));

check('two-decimal labels keep their final 9', `
Per 100 g
Energy 226 kcal
Carbohydrate 35.81 g
Sugars 10.70 g
Protein 3.25 g
Total Fat 7.89 g`, values(226, 3.25, 35.81, 7.89));

check('nothing useful', 'BEST BEFORE 12 03 2027', {
    basis_amount: null, unit: 'g', serving_size: null, ...values(null, null, null, null),
    missing: ['basis_amount', 'serving_size', 'calories', 'protein', 'carbs', 'fat'],
});
check('empty text', '', values(null, null, null, null));

test('quality prefers complete and consistent readings', () => {
    const good = labelQuality(biscuit);
    assert.ok(good > labelQuality({ ...biscuit, fat: 1.6 }));
    assert.ok(labelQuality({ ...biscuit, fat: 1.6 }) > labelQuality({ ...biscuit, fat: null }));
    assert.ok(good > labelQuality({ ...biscuit, fat: 10.3 }));
    assert.ok(good > labelQuality({ ...biscuit, basis_amount: null }));
});

test('real Malay label: decimal points lost to blur are restored from the calories', () => {
    const result = parseLabel(`Maklumat Pemakanan:
Saiz Hidangan: 140 g
Hidangan Setiap Bungkusan: 1
Tenaga 305 kcal (1281 KJ)
Protein 181g
Karbohidrat 326g
Lemak 113g
Jumlah Gula 24g
Natrium 1642 mg`);
    assert.deepEqual(result, { basis_amount: 140, unit: 'g', serving_size: 140, calories: 305, protein: 18.1, carbs: 32.6, fat: 11.3, missing: [] });
});

test('a lost decimal point that still fits the weight is restored from the calories', () => {
    // 4.5 g protein read as 45: 45 + 20 + 3 g fits in 100 g, but not in 125 kcal.
    const label = (protein) => parseLabel(`Setiap 100 g\nTenaga 125 kcal\nProtein ${protein}\nKarbohidrat 20.0 g\nLemak 3.0 g`);
    assert.equal(label('45g').protein, 4.5);
    assert.equal(label('4.5 g').protein, 4.5);
});

test('packet size comes from the net weight or the number of servings', () => {
    const grams = { serving_size: 30, unit: 'g' };
    const cases = [
        ['Saiz Hidangan: 30 g\nHidangan Setiap Bungkusan: 1\nTenaga 305 kcal', 30],
        ['Hidangan Setiap Bungkusan: l\nTenaga 305 kcal', 30],
        ['Hidangan Setiap Bungkusan / Servings Per Package: 6', 180],
        ['Servings per pack: about 6.5', 195],
        ['8 servings per container\nServing size 2/3 cup (30g)', 240],
        ['8 servings per container Serving size 30g', 240],
        ['Servings per package: 6\nBerat Bersih: 185 g', 185],
        ['Net Weight 1.5 kg', 1500],
        ['Servings per package:\nEnergy 305 kcal', null],
        ['Servings per package (30 g)', null],
        ['Saiz Hidangan: 30 g', null],
        ['', null],
    ];
    for (const [text, expected] of cases) assert.equal(readPacketSize(text, grams), expected, text);
    assert.equal(readPacketSize('Net weight 200 g\nServings per can 1', { serving_size: 250, unit: 'ml' }), 250);
    assert.equal(readPacketSize('Isi padu bersih 1 L', { serving_size: 250, unit: 'ml' }), 1000);
    assert.equal(readPacketSize('Servings per package: 6', { serving_size: null, unit: 'g' }), null);
});
