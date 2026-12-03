// A starter set of ICD-10 codes for primary care and paediatrics. This is NOT the full WHO ICD-10 list:
// it is a working subset a clinic can start with, and it says so wherever it is shown.
// Labels follow the WHO ICD-10 wording in English and a plain Arabic equivalent.
export const ICD_STARTER = [
  { code: 'A09', en: 'Infectious gastroenteritis and colitis, unspecified', ar: 'نزلة معوية معدية' },
  { code: 'A01.0', en: 'Typhoid fever', ar: 'حمى التيفويد' },
  { code: 'A91', en: 'Dengue fever', ar: 'حمى الضنك' },
  { code: 'B01.9', en: 'Varicella (chickenpox), unspecified', ar: 'الجديري المائي' },
  { code: 'B07', en: 'Viral warts', ar: 'الثآليل الفيروسية' },
  { code: 'B34.9', en: 'Viral infection, unspecified', ar: 'عدوى فيروسية غير محددة' },
  { code: 'D50.9', en: 'Iron deficiency anaemia, unspecified', ar: 'أنيميا نقص الحديد' },
  { code: 'E03.9', en: 'Hypothyroidism, unspecified', ar: 'قصور الغدة الدرقية' },
  { code: 'E11.9', en: 'Type 2 diabetes mellitus without complications', ar: 'سكري من النوع الثاني بدون مضاعفات' },
  { code: 'E55.9', en: 'Vitamin D deficiency, unspecified', ar: 'نقص فيتامين د' },
  { code: 'E78.5', en: 'Hyperlipidaemia, unspecified', ar: 'ارتفاع الدهون بالدم' },
  { code: 'E86', en: 'Volume depletion (dehydration)', ar: 'الجفاف' },
  { code: 'F32.9', en: 'Depressive episode, unspecified', ar: 'نوبة اكتئاب' },
  { code: 'F41.1', en: 'Generalised anxiety disorder', ar: 'قلق عام' },
  { code: 'F90.0', en: 'Attention-deficit hyperactivity disorder', ar: 'فرط الحركة وتشتت الانتباه' },
  { code: 'G43.909', en: 'Migraine, unspecified', ar: 'الصداع النصفي' },
  { code: 'H10.9', en: 'Conjunctivitis, unspecified', ar: 'التهاب الملتحمة' },
  { code: 'H52.1', en: 'Myopia', ar: 'قصر النظر' },
  { code: 'H66.9', en: 'Otitis media, unspecified', ar: 'التهاب الأذن الوسطى' },
  { code: 'I10', en: 'Essential (primary) hypertension', ar: 'ارتفاع ضغط الدم الأساسي' },
  { code: 'I25.10', en: 'Atherosclerotic heart disease of native coronary artery', ar: 'تصلب الشرايين التاجية' },
  { code: 'I48.91', en: 'Unspecified atrial fibrillation', ar: 'رجفان أذيني' },
  { code: 'J00', en: 'Acute nasopharyngitis (common cold)', ar: 'نزلة برد' },
  { code: 'J01.90', en: 'Acute sinusitis, unspecified', ar: 'التهاب الجيوب الأنفية الحاد' },
  { code: 'J02.9', en: 'Acute pharyngitis, unspecified', ar: 'التهاب البلعوم الحاد' },
  { code: 'J06.9', en: 'Acute upper respiratory infection, unspecified', ar: 'التهاب الجهاز التنفسي العلوي' },
  { code: 'J18.9', en: 'Pneumonia, unspecified organism', ar: 'التهاب رئوي' },
  { code: 'J20.9', en: 'Acute bronchitis, unspecified', ar: 'التهاب شعبي حاد' },
  { code: 'J30.9', en: 'Allergic rhinitis, unspecified', ar: 'حساسية الأنف' },
  { code: 'J35.01', en: 'Chronic tonsillitis', ar: 'التهاب اللوزتين المزمن' },
  { code: 'J44.9', en: 'Chronic obstructive pulmonary disease, unspecified', ar: 'انسداد رئوي مزمن' },
  { code: 'J45.909', en: 'Unspecified asthma, uncomplicated', ar: 'الربو' },
  { code: 'K02.9', en: 'Dental caries, unspecified', ar: 'تسوس الأسنان' },
  { code: 'K21.9', en: 'Gastro-oesophageal reflux disease without oesophagitis', ar: 'ارتجاع المريء' },
  { code: 'K29.7', en: 'Gastritis, unspecified', ar: 'التهاب المعدة' },
  { code: 'K35.80', en: 'Unspecified acute appendicitis', ar: 'التهاب الزائدة الدودية' },
  { code: 'K52.9', en: 'Noninfective gastroenteritis and colitis', ar: 'التهاب معوي غير معدٍ' },
  { code: 'K59.0', en: 'Constipation', ar: 'الإمساك' },
  { code: 'L03.90', en: 'Cellulitis, unspecified', ar: 'التهاب النسيج الخلوي' },
  { code: 'L20.9', en: 'Atopic dermatitis, unspecified', ar: 'الأكزيما التأتبية' },
  { code: 'L30.9', en: 'Dermatitis, unspecified', ar: 'التهاب جلدي' },
  { code: 'M17.9', en: 'Osteoarthritis of knee, unspecified', ar: 'خشونة الركبة' },
  { code: 'M54.5', en: 'Low back pain', ar: 'ألم أسفل الظهر' },
  { code: 'M79.1', en: 'Myalgia', ar: 'ألم عضلي' },
  { code: 'N18.9', en: 'Chronic kidney disease, unspecified', ar: 'مرض كلوي مزمن' },
  { code: 'N30.0', en: 'Acute cystitis', ar: 'التهاب المثانة الحاد' },
  { code: 'N39.0', en: 'Urinary tract infection, site not specified', ar: 'التهاب المسالك البولية' },
  { code: 'N76.0', en: 'Acute vaginitis', ar: 'التهاب المهبل الحاد' },
  { code: 'N91.2', en: 'Amenorrhoea, unspecified', ar: 'انقطاع الطمث' },
  { code: 'N94.6', en: 'Dysmenorrhoea, unspecified', ar: 'آلام الدورة الشهرية' },
  { code: 'O80', en: 'Encounter for full-term uncomplicated delivery', ar: 'ولادة طبيعية مكتملة' },
  { code: 'R10.4', en: 'Other and unspecified abdominal pain', ar: 'ألم بالبطن' },
  { code: 'R50.9', en: 'Fever, unspecified', ar: 'حمى غير محددة' },
  { code: 'R51', en: 'Headache', ar: 'صداع' },
  { code: 'S93.4', en: 'Sprain of ankle', ar: 'التواء الكاحل' },
  { code: 'T78.4', en: 'Allergy, unspecified', ar: 'حساسية غير محددة' },
  { code: 'Z00.129', en: 'General paediatric examination, without abnormal findings', ar: 'فحص أطفال دوري' },
  { code: 'Z23', en: 'Encounter for immunisation', ar: 'زيارة تطعيم' },
];

const norm = (s) => String(s || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();

// Code first, then the label in the language being used, then the other label.
export function searchIcd(query, { lang = 'en', limit = 8, list = ICD_STARTER } = {}) {
  const q = norm(query);
  if (!q) return [];
  const scored = [];
  for (const item of list) {
    const code = norm(item.code);
    const en = norm(item.en);
    const ar = String(item.ar || '');
    let score = 0;
    if (code === q) score = 100;
    else if (code.startsWith(q)) score = 80;
    else if (code.replace('.', '').startsWith(q.replace('.', ''))) score = 70;
    else if (en.startsWith(q) || ar.startsWith(q)) score = 60;
    else if (en.includes(q) || ar.includes(query.trim())) score = 40;
    if (score) scored.push({ ...item, score });
  }
  return scored.sort((a, b) => b.score - a.score || a.code.localeCompare(b.code)).slice(0, limit);
}

export const icdByCode = (code) => ICD_STARTER.find((x) => x.code === code) || null;
export const icdLabel = (item, lang = 'en') => (item ? `${item.code} · ${lang === 'ar' && item.ar ? item.ar : item.en}` : '');
