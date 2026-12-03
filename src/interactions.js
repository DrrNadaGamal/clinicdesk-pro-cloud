// Drug interaction checks for the prescription screen.
//
// This is a STARTER list, not a clinical database. It was compiled by hand from the BNF, Stockley's Drug
// Interactions and FDA product labels, and it covers only pairs that are common in primary care. A clinic
// must have its pharmacist review and extend it before it is relied on. The app says that wherever it warns.

export const SOURCES = 'Starter list compiled from the BNF, Stockley\'s Drug Interactions and FDA product labels. A pharmacist must review it for this clinic.';

export const GROUPS = {
  warfarin: { label: 'Warfarin', re: /warfarin|coumadin|marevan/i },
  nsaid: { label: 'NSAID', re: /ibuprofen|brufen|diclofenac|voltaren|naproxen|ketorolac|piroxicam|indomethacin|mefenamic|celecoxib/i },
  aspirin: { label: 'Aspirin', re: /aspirin|acetyl ?salicylic/i },
  acei: { label: 'ACE inhibitor', re: /captopril|enalapril|lisinopril|ramipril|perindopril/i },
  arb: { label: 'ARB', re: /losartan|valsartan|candesartan|telmisartan/i },
  loop: { label: 'Loop diuretic', re: /furosemide|lasix|torasemide/i },
  thiazide: { label: 'Thiazide diuretic', re: /hydrochlorothiazide|indapamide|chlorthalidone/i },
  ksparing: { label: 'Potassium-sparing diuretic', re: /spironolactone|eplerenone/i },
  ssri: { label: 'SSRI', re: /sertraline|fluoxetine|paroxetine|citalopram|escitalopram|fluvoxamine/i },
  maoi: { label: 'MAOI', re: /phenelzine|tranylcypromine|moclobemide|selegiline/i },
  tramadol: { label: 'Tramadol', re: /tramadol|tramal/i },
  triptan: { label: 'Triptan', re: /sumatriptan|rizatriptan|zolmitriptan/i },
  nsbb: { label: 'Non-selective beta blocker', re: /propranolol|nadolol|timolol/i },
  beta2: { label: 'Beta-2 agonist', re: /salbutamol|albuterol|ventolin|formoterol|salmeterol/i },
  macrolide: { label: 'Macrolide', re: /azithromycin|clarithromycin|erythromycin/i },
  quinolone: { label: 'Fluoroquinolone', re: /ciprofloxacin|levofloxacin|moxifloxacin|ofloxacin/i },
  statin: { label: 'Statin', re: /simvastatin|atorvastatin|rosuvastatin|pravastatin/i },
  azole: { label: 'Azole antifungal', re: /fluconazole|ketoconazole|itraconazole/i },
  methotrexate: { label: 'Methotrexate', re: /methotrexate/i },
  digoxin: { label: 'Digoxin', re: /digoxin|lanoxin/i },
  amiodarone: { label: 'Amiodarone', re: /amiodarone/i },
  verapamil: { label: 'Verapamil or diltiazem', re: /verapamil|diltiazem/i },
  lithium: { label: 'Lithium', re: /lithium/i },
  clopidogrel: { label: 'Clopidogrel', re: /clopidogrel|plavix/i },
  omeprazole: { label: 'Omeprazole or esomeprazole', re: /omeprazole|esomeprazole/i },
  ondansetron: { label: 'Ondansetron', re: /ondansetron|zofran/i },
  tizanidine: { label: 'Tizanidine', re: /tizanidine/i },
  allopurinol: { label: 'Allopurinol', re: /allopurinol/i },
  azathioprine: { label: 'Azathioprine', re: /azathioprine/i },
  phenytoin: { label: 'Phenytoin', re: /phenytoin|epanutin/i },
  paracetamol: { label: 'Paracetamol', re: /paracetamol|acetaminophen|panadol/i },
  steroid: { label: 'Corticosteroid', re: /prednisolone|prednisone|dexamethasone|hydrocortisone/i },
  levothyroxine: { label: 'Levothyroxine', re: /levothyroxine|thyroxine|eltroxin/i },
  sulfonylurea: { label: 'Sulfonylurea', re: /glibenclamide|gliclazide|glimepiride/i },
  insulin: { label: 'Insulin', re: /insulin/i },
  tetracycline: { label: 'Tetracycline', re: /tetracycline|doxycycline/i },
  isotretinoin: { label: 'Isotretinoin', re: /isotretinoin|roaccutane/i },
  antacid: { label: 'Antacid or iron', re: /antacid|aluminium hydroxide|magnesium hydroxide|calcium carbonate|ferrous|iron (tablet|syrup)/i },
  penicillin: { label: 'Penicillin', re: /penicillin|amoxicillin|ampicillin|clavulan|augmentin/i },
  sulfa: { label: 'Sulfonamide', re: /sulfa|sulfamethoxazole|trimethoprim|co-trimoxazole|septazole/i },
};

const RULES = [
  { a: 'warfarin', b: 'nsaid', severity: 'major', why: 'Together they can cause serious stomach or gut bleeding.', whyAr: 'مع بعض ممكن يسببوا نزيف شديد في المعدة أو الأمعاء.' },
  { a: 'warfarin', b: 'aspirin', severity: 'major', why: 'Both thin the blood; bleeding risk rises sharply.', whyAr: 'الاتنين بيميّعوا الدم، وخطر النزيف بيزيد بشكل كبير.' },
  { a: 'warfarin', b: 'macrolide', severity: 'moderate', why: 'The antibiotic can raise the INR and the bleeding risk.', whyAr: 'المضاد الحيوي ممكن يرفع تحليل السيولة (INR) وخطر النزيف.' },
  { a: 'warfarin', b: 'quinolone', severity: 'moderate', why: 'The antibiotic can raise the INR; check it during the course.', whyAr: 'المضاد الحيوي ممكن يرفع السيولة؛ يفضل متابعتها.' },
  { a: 'warfarin', b: 'azole', severity: 'major', why: 'Fluconazole strongly raises warfarin levels and bleeding risk.', whyAr: 'مضاد الفطريات بيرفع مستوى الوارفارين وخطر النزيف بشدة.' },
  { a: 'warfarin', b: 'paracetamol', severity: 'minor', why: 'Regular high-dose paracetamol can nudge the INR up.', whyAr: 'الباراسيتامول بجرعات عالية بانتظام ممكن يرفع السيولة شوية.' },
  { a: 'warfarin', b: 'phenytoin', severity: 'major', why: 'Each changes the other\'s level; both need monitoring.', whyAr: 'كل واحد بيأثر على مستوى التاني؛ لازم متابعة.' },
  { a: 'ssri', b: 'maoi', severity: 'major', why: 'Serotonin syndrome risk. Never combine.', whyAr: 'خطر متلازمة السيروتونين. ممنوع الجمع بينهم.' },
  { a: 'ssri', b: 'tramadol', severity: 'major', why: 'Serotonin syndrome and seizure risk.', whyAr: 'خطر متلازمة السيروتونين والتشنجات.' },
  { a: 'ssri', b: 'triptan', severity: 'moderate', why: 'Serotonin syndrome risk, usually mild.', whyAr: 'خطر متلازمة السيروتونين، عادة بسيط.' },
  { a: 'ssri', b: 'nsaid', severity: 'moderate', why: 'Higher risk of stomach bleeding.', whyAr: 'خطر أعلى لنزيف المعدة.' },
  { a: 'ssri', b: 'aspirin', severity: 'moderate', why: 'Higher risk of stomach bleeding.', whyAr: 'خطر أعلى لنزيف المعدة.' },
  { a: 'acei', b: 'ksparing', severity: 'major', why: 'Dangerous potassium rise (hyperkalaemia).', whyAr: 'ارتفاع خطير في البوتاسيوم.' },
  { a: 'acei', b: 'nsaid', severity: 'moderate', why: 'Kidney function can drop, especially when dehydrated.', whyAr: 'وظائف الكلى ممكن تنخفض، خصوصاً مع الجفاف.' },
  { a: 'acei', b: 'arb', severity: 'major', why: 'Two drugs on the same system: kidney and potassium risk.', whyAr: 'اتنين على نفس النظام: خطر على الكلى والبوتاسيوم.' },
  { a: 'arb', b: 'ksparing', severity: 'major', why: 'Dangerous potassium rise (hyperkalaemia).', whyAr: 'ارتفاع خطير في البوتاسيوم.' },
  { a: 'loop', b: 'nsaid', severity: 'moderate', why: 'The diuretic works less and the kidney is under more strain.', whyAr: 'المدر البولي بيقل مفعوله والكلى بتتعب أكتر.' },
  { a: 'loop', b: 'lithium', severity: 'major', why: 'Lithium levels rise to toxic range.', whyAr: 'مستوى الليثيوم بيرتفع لدرجة سامة.' },
  { a: 'nsbb', b: 'beta2', severity: 'major', why: 'The beta blocker can block the inhaler and trigger bronchospasm in asthma.', whyAr: 'حاجب بيتا ممكن يلغي مفعول البخاخ ويسبب ضيق شعب في الربو.' },
  { a: 'statin', b: 'macrolide', severity: 'major', why: 'Clarithromycin or erythromycin raise statin levels: muscle damage risk.', whyAr: 'المضاد الحيوي بيرفع مستوى الستاتين: خطر على العضلات.' },
  { a: 'statin', b: 'azole', severity: 'major', why: 'Azole antifungals raise statin levels: muscle damage risk.', whyAr: 'مضاد الفطريات بيرفع مستوى الستاتين: خطر على العضلات.' },
  { a: 'quinolone', b: 'tizanidine', severity: 'major', why: 'Blood pressure can crash. Contraindicated.', whyAr: 'ضغط الدم ممكن ينهار. ممنوع الجمع.' },
  { a: 'quinolone', b: 'antacid', severity: 'moderate', why: 'Antacids and iron block the antibiotic: separate by 2 hours.', whyAr: 'مضادات الحموضة والحديد بيمنعوا امتصاص المضاد الحيوي: افصل ساعتين.' },
  { a: 'tetracycline', b: 'antacid', severity: 'moderate', why: 'Antacids and iron block the antibiotic: separate by 2 hours.', whyAr: 'مضادات الحموضة والحديد بيمنعوا امتصاص المضاد الحيوي: افصل ساعتين.' },
  { a: 'tetracycline', b: 'isotretinoin', severity: 'major', why: 'Raised pressure inside the skull.', whyAr: 'ارتفاع ضغط المخ.' },
  { a: 'omeprazole', b: 'clopidogrel', severity: 'moderate', why: 'Omeprazole lowers the protective effect of clopidogrel.', whyAr: 'الأوميبرازول بيقلل مفعول الكلوبيدوجريل.' },
  { a: 'methotrexate', b: 'nsaid', severity: 'major', why: 'NSAIDs raise methotrexate levels: bone-marrow and kidney toxicity.', whyAr: 'مضادات الالتهاب بترفع مستوى الميثوتريكسيت: سمية على النخاع والكلى.' },
  { a: 'methotrexate', b: 'aspirin', severity: 'major', why: 'Aspirin raises methotrexate levels: toxicity risk.', whyAr: 'الأسبرين بيرفع مستوى الميثوتريكسيت: خطر سمية.' },
  { a: 'digoxin', b: 'amiodarone', severity: 'major', why: 'Amiodarone doubles digoxin levels: toxicity.', whyAr: 'الأميودارون بيضاعف مستوى الديجوكسين: سمية.' },
  { a: 'digoxin', b: 'verapamil', severity: 'major', why: 'Digoxin levels rise; the heart rate can drop too far.', whyAr: 'مستوى الديجوكسين بيرتفع ونبض القلب ممكن يقل جداً.' },
  { a: 'lithium', b: 'nsaid', severity: 'major', why: 'Lithium levels rise to toxic range.', whyAr: 'مستوى الليثيوم بيرتفع لدرجة سامة.' },
  { a: 'lithium', b: 'acei', severity: 'major', why: 'Lithium levels rise to toxic range.', whyAr: 'مستوى الليثيوم بيرتفع لدرجة سامة.' },
  { a: 'macrolide', b: 'ondansetron', severity: 'moderate', why: 'Both lengthen the QT interval on the ECG.', whyAr: 'الاتنين بيطوّلوا فترة QT في رسم القلب.' },
  { a: 'allopurinol', b: 'azathioprine', severity: 'major', why: 'Azathioprine levels rise sharply: bone-marrow suppression.', whyAr: 'مستوى الأزاثيوبرين بيرتفع بشدة: تثبيط النخاع العظمي.' },
  { a: 'ksparing', b: 'antacid', severity: 'moderate', why: 'Potassium supplements with spironolactone can push potassium too high.', whyAr: 'مكملات البوتاسيوم مع الإسبيرونولاكتون ممكن ترفع البوتاسيوم جداً.' },
  { a: 'sulfonylurea', b: 'insulin', severity: 'moderate', why: 'Two glucose-lowering drugs: low blood sugar risk.', whyAr: 'اتنين بينزلوا السكر: خطر انخفاض السكر.' },
  { a: 'steroid', b: 'nsaid', severity: 'moderate', why: 'Higher risk of stomach ulcers and bleeding.', whyAr: 'خطر أعلى لقرح ونزيف المعدة.' },
  { a: 'levothyroxine', b: 'antacid', severity: 'moderate', why: 'Antacids and iron block levothyroxine: separate by 4 hours.', whyAr: 'مضادات الحموضة والحديد بيمنعوا امتصاص الثيروكسين: افصل ٤ ساعات.' },
];

const DUPLICATE_GROUPS = ['nsaid', 'acei', 'arb', 'ssri', 'statin', 'penicillin', 'beta2'];
const ALLERGY_CLASSES = { penicillin: /penicillin|amoxicillin|ampicillin|augmentin/i, sulfa: /sulfa|septazole|trimethoprim/i, nsaid: /ibuprofen|diclofenac|nsaid|naproxen|aspirin/i };

export const groupsOf = (name) => Object.entries(GROUPS).filter(([, g]) => g.re.test(String(name || ''))).map(([k]) => k);
export const labelOf = (key) => (GROUPS[key] ? GROUPS[key].label : key);

export function checkRx(names = [], { activeNames = [], allergies = '' } = {}) {
  const rx = names.map((n) => ({ name: String(n || '').trim(), groups: groupsOf(n) })).filter((x) => x.name);
  const active = activeNames.map((n) => ({ name: String(n || '').trim(), groups: groupsOf(n) })).filter((x) => x.name);
  const alerts = [];
  const seen = new Set();
  const add = (a) => { const k = a.severity + '|' + a.title + '|' + a.detail; if (!seen.has(k)) { seen.add(k); alerts.push(a); } };

  for (let i = 0; i < rx.length; i++) {
    for (let j = i + 1; j < rx.length; j++) {
      for (const rule of RULES) {
        const x = rx[i], y = rx[j];
        const hit = (x.groups.includes(rule.a) && y.groups.includes(rule.b)) || (x.groups.includes(rule.b) && y.groups.includes(rule.a));
        if (hit) add({ severity: rule.severity, title: `${labelOf(rule.a)} + ${labelOf(rule.b)}`, detail: rule.why, detailAr: rule.whyAr, pair: [x.name, y.name] });
      }
    }
    for (const other of active) {
      for (const rule of RULES) {
        const x = rx[i];
        const hit = (x.groups.includes(rule.a) && other.groups.includes(rule.b)) || (x.groups.includes(rule.b) && other.groups.includes(rule.a));
        if (hit) add({ severity: rule.severity, title: `${labelOf(rule.a)} + ${labelOf(rule.b)}`, detail: rule.why + ' (with a medicine the patient already takes)', detailAr: rule.whyAr + ' (مع دوا المريض بياخده بالفعل)', pair: [x.name, other.name] });
      }
    }
    const dup = rx.find((o, k) => k < i && o.groups.some((g) => DUPLICATE_GROUPS.includes(g) && rx[i].groups.includes(g)));
    if (dup) add({ severity: 'major', title: 'Duplicate therapy', detail: `${rx[i].name} and ${dup.name} are the same class; only one is usually needed.`, detailAr: `${rx[i].name} و${dup.name} من نفس المجموعة؛ عادة واحد يكفي.`, pair: [rx[i].name, dup.name] });
  }

  const allergyText = String(allergies || '');
  if (allergyText.trim()) {
    for (const x of rx) {
      for (const [cls, re] of Object.entries(ALLERGY_CLASSES)) {
        if (re.test(allergyText) && x.groups.includes(cls)) add({ severity: 'major', title: `Allergy: ${labelOf(cls)}`, detail: `${x.name} belongs to the class the patient is allergic to (${allergyText}).`, detailAr: `${x.name} من نفس مجموعة اللي المريض عنده حساسية منه (${allergyText}).`, pair: [x.name] });
      }
    }
  }

  const rank = { major: 0, moderate: 1, minor: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

export const worstSeverity = (alerts) => (alerts.some((a) => a.severity === 'major') ? 'major' : alerts.some((a) => a.severity === 'moderate') ? 'moderate' : alerts.length ? 'minor' : null);
