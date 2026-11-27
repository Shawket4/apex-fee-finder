/**
 * All user-facing strings, keyed by language. Plain object, no library.
 *
 * Terminology follows apex-react's ar.json so the apps agree:
 *   Terminal المستودع · Drop-off نقطة التسليم · Distance المسافة · Fee الأجرة
 *   Company الشركة · km كم · Search بحث · Sign in/out تسجيل الدخول/الخروج
 *   band فئة
 *
 * Not translated, by design: names from the API (rendered verbatim) and the
 * English `explanation` / `detail` strings the service composes for estimates.
 *
 * Page chrome (masthead, language/theme controls, login page) is not here:
 * it belongs to the page that hosts the finder.
 */

export type Lang = 'ar' | 'en';
export type Messages = Record<string, string>;
/** Per-language string overrides, e.g. `{ en: { 'note.fee.body': '…' } }`. */
export type MessageOverrides = Partial<Record<Lang, Partial<Messages>>>;
export type Vars = Record<string, string | number>;
export type Translate = (key: string, vars?: Vars) => string;

const ar: Messages = {
  'app.titleTab': 'الاستعلام عن أجرة المسار · أبيكس للنقل',
  'app.pickerHeading': 'اختيار المسار',
  'app.resultHeading': 'النتيجة',

  'field.company': 'الشركة',
  'field.terminal': 'المستودع',
  'field.dropOff': 'نقطة التسليم',

  'ph.loadingCompanies': 'جاري تحميل الشركات…',
  'ph.chooseCompany': 'اختر الشركة',
  'ph.chooseCompanyFirst': 'اختر الشركة أولاً',
  'ph.loadingTerminals': 'جاري تحميل المستودعات…',
  'ph.chooseTerminal': 'اختر المستودع',
  'ph.chooseTerminalFirst': 'اختر المستودع أولاً',
  'ph.loadingDropOffs': 'جاري تحميل نقاط التسليم…',
  'ph.chooseDropOff': 'اختر نقطة التسليم',
  'ph.noCompanies': 'لا توجد شركات',
  'ph.noTerminals': 'لا توجد مستودعات لهذه الشركة',
  'ph.noDropOffs': 'لا توجد نقاط تسليم متاحة',
  'ph.failCompanies': 'تعذر تحميل الشركات',
  'ph.failTerminals': 'تعذر تحميل المستودعات',
  'ph.failDropOffs': 'تعذر تحميل نقاط التسليم',

  'cb.search': 'ابحث…',
  'cb.open': 'فتح القائمة',
  'map.openInGoogle': 'فتح في خرائط جوجل',
  'map.coords': 'الإحداثيات',
  'cb.close': 'إغلاق',
  'cb.done': 'تم',
  'cb.noMatches': 'لا توجد نتائج مطابقة',
  'cb.noMatchesDropOff': 'لا توجد نقاط تسليم مطابقة',
  'cb.estimateOnly': 'تقدير فقط',

  'group.recorded': 'مسجّلة من {terminal} ({n})',
  'group.estimateOnly': 'غير مسجّلة من {terminal} — تقدير فقط ({n})',

  'hint.companies': '{n} شركة',
  'hint.companyMeta': '{t} مستودع · {d} نقطة تسليم · {m} ربط مسجّل',
  'hint.noCompanies': 'لم تُرجع قاعدة البيانات أي شركات.',
  'hint.terminals': '{n} مستودع',
  'hint.terminalMeta': '{n} نقطة تسليم مسجّلة',
  'hint.notPinned': 'غير مثبّت على الخريطة',
  'hint.noTerminals': 'لا توجد مستودعات للشركة {company} في قاعدة البيانات.',
  'hint.dropOffs': '{a} مسجّلة',
  'hint.dropOffsEst': '{b} تقدير فقط',
  'hint.noDropOffs': 'لا شيء مسجّل من {terminal}، ولا توجد لدى {company} نقاط تسليم أخرى يمكن التقدير منها.',

  'err.network': 'تعذر الوصول إلى الخادم. تحقق من الاتصال وحاول مرة أخرى.',
  'err.server': 'فشلت الخدمة ({msg}). حاول مرة أخرى بعد قليل.',
  'err.rejected': 'رُفض الطلب: {msg}.',
  'err.parse': 'أعاد الخادم استجابة غير قابلة للقراءة.',
  'err.generic': 'حدث خطأ.',
  'err.expired': 'انتهت جلستك. جارٍ تحويلك إلى تسجيل الدخول…',
  'err.unauthorized': 'لم تسجّل الدخول، أو انتهت جلستك.',
  'err.unexpectedResult': 'استجابة غير متوقعة من الخدمة.',
  'err.unknownResultType': 'نوع نتيجة غير معروف "{type}".',
  'btn.retry': 'إعادة المحاولة',
  'btn.tryAgain': 'حاول مرة أخرى',

  'idle.all': 'اختر الشركة والمستودع ونقطة التسليم أعلاه. ستظهر هنا المسافة والأجرة / الفئة المسجّلة لهذا المسار.',
  'idle.terminal': 'اختر المستودع ثم نقطة التسليم.',
  'idle.dropOff': 'اختر نقطة التسليم لعرض المسافة والأجرة / الفئة المسجّلة لهذا المسار.',
  'loading.lookup': 'جارٍ البحث عن {terminal} ← {dropOff}…',

  'result.failed': 'تعذر الاستعلام عن المسار.',
  'result.companiesFailed': 'تعذر تحميل الشركات.',
  'badge.failed': 'فشل الطلب',
  'badge.exact': 'ربط مسجّل',
  'badge.estimate': 'تقدير — لا يوجد ربط مسجّل',
  'badge.unknown': 'لا توجد بيانات',

  'route.to': 'إلى',
  'route.arrow': '←',

  'fig.distance': 'المسافة',
  'fig.fee': 'الأجرة / الفئة',
  'fig.estDistance': 'المسافة التقديرية',
  'fig.estFee': 'الأجرة / الفئة التقديرية',
  'fig.approx': 'تقريباً',
  'fig.notRecorded': 'غير مسجّل',
  'fig.withheld': 'محجوبة',
  'unit.km': 'كم',
  'unit.hours': '{h} ساعة',
  'unit.minutes': '{m} دقيقة',
  'unit.hoursMinutes': '{h} ساعة {m} دقيقة',

  'est.lede':
    'لا يوجد ربط أجرة من {terminal} إلى {dropOff}. الأرقام أدناه مستنتجة من مسارات مسجّلة أخرى. تحقق منها قبل الاعتماد عليها.',
  'est.method': 'الطريقة:',
  'est.sourceDetail': 'تفاصيل المصدر (بالإنجليزية، كما وردت من الخدمة)',
  'est.foot': 'لا شيء في هذه البطاقة قيمة مسجّلة. إنه تقدير مبني على الروابط المذكورة كأدلة.',

  'conf.high': 'ثقة عالية',
  'conf.medium': 'ثقة متوسطة',
  'conf.low': 'ثقة منخفضة',
  'conf.unknown': 'درجة الثقة غير معروفة',

  'method.nearby_drop_off': 'نقطة تسليم مجاورة، نفس المستودع',
  'method.same_drop_off_other_terminal': 'نفس نقطة التسليم، مستودع مختلف',
  'method.company_distance_ratio': 'مسافة خط مستقيم معدّلة',
  'method.similar_name': 'اسم مشابه',
  'methodDesc.nearby_drop_off': 'نقطة تسليم أخرى قريبة جغرافياً من هذه مسجّلة من نفس المستودع. أقوى إشارة.',
  'methodDesc.same_drop_off_other_terminal': 'نقطة التسليم نفسها مسجّلة من مستودع مختلف لنفس الشركة.',
  'methodDesc.company_distance_ratio':
    'لا توجد نقطة قريبة. ضُربت مسافة الخط المستقيم في نسبة الطريق/الخط المستقيم المعتادة لهذه الشركة، ثم قُرئت الأجرة من منحنى المسافة ← الأجرة الخاص بها.',
  'methodDesc.similar_name': 'الإحداثيات مفقودة، لكن نقطة تسليم مسجّلة من هذا المستودع تحمل اسماً شبه مطابق.',

  'cross.title': 'تحقق متقاطع: منحنى المسافة ← الأجرة للشركة',
  'cross.none': 'لا يتوفر تحقق متقاطع من فئة المسافة لهذه الشركة عند هذه المسافة.',
  'cross.curvePuts': 'منحنى المسافة ← الأجرة الخاص بـ {company} يضع ≈{km} كم عند الأجرة / الفئة',
  'cross.noFee': '. التقدير أعلاه لا يحمل أجرة خاصة به.',
  'cross.agree': 'يتفق مع التقدير.',
  'cross.disagree': 'تعارض.',
  'cross.butEstimate': '، لكن التقدير يقول',
  'cross.treat': '. اعتبر الأجرة / الفئة غير محسومة وراجع الأدلة أدناه.',

  'driven.title': 'المسافة الفعلية لشاحناتنا',
  'driven.loading': 'جاري التحقق من تدقيق الرحلات…',
  'driven.typical': 'الرحلة المعتادة',
  'driven.range': 'معظم الرحلات بين {low} و{high} كم',
  'driven.count': 'عدد الرحلات المدقّقة: {n} · {days}',
  'driven.agrees': 'قريبة من المسافة المسجّلة {km} كم (الفرق {diffKm} كم، {pct}%).',
  'driven.longer':
    'تقطع الشاحنات مسافة أطول بنسبة {pct}% من المسافة المسجّلة {km} كم (بزيادة {diffKm} كم). قد تكون المسافة المسجّلة أقصر من الواقع.',
  'driven.shorter':
    'تقطع الشاحنات مسافة أقصر بنسبة {pct}% من المسافة المسجّلة {km} كم (بنقص {diffKm} كم). راجع المسافة المسجّلة.',
  'driven.tooFew': 'عدد الرحلات حتى الآن قليل جداً للمقارنة بالمسافة المسجّلة.',
  'driven.noRecorded': 'لا توجد مسافة مسجّلة لهذا المسار للمقارنة بها.',
  'driven.noTrips': 'لم تُدقَّق بعد أي رحلة انطلقت مباشرة من هذا المستودع إلى نقطة التسليم هذه.',
  'driven.unavailable': 'تعذّر الوصول إلى تدقيق الرحلات، لذا لا تظهر المسافة الفعلية.',
  'driven.how':
    'من تتبّع الشاحنات (GPS): المرحلة الأولى من كل رحلة، من المستودع إلى نقطة التسليم هذه مباشرة، دون توقف في الجراج.',

  'basis.title': 'الأدلة الداعمة ({n})',
  'basis.recorded': 'مسجّل',
  'basis.feeBand': 'الأجرة / الفئة {fee}',

  'unknown.fallback': 'لا يوجد ربط لهذا المسار ولا يمكن تقدير شيء.',
  'unknown.muted':
    'لا توجد مسافة أو أجرة / فئة مسجّلة لهذا المسار، ولا يوجد ربط قريب يمكن التقدير منه. لا يُعرض رقم بدلاً من رقم مضلّل.',

  'map.title': 'الخريطة',
  'map.loading': 'جارٍ تحميل الخريطة…',
  'map.failed': 'تعذر تحميل الخريطة. الأرقام أعلاه غير متأثرة.',
  'map.tiles': 'تعذر تحميل بلاطات الخريطة. الأرقام أعلاه غير متأثرة.',
  'map.aria': 'خريطة المسار (تكميلية؛ الأرقام أعلاه هي المرجع)',
  'map.note.both': 'الخط المتقطع هو الخط المستقيم بطول {km} كم بين النقطتين، وليس مسار طريق.',
  'map.note.bothNoKm': 'الخط المتقطع هو الخط المستقيم بين النقطتين، وليس مسار طريق.',
  'map.note.basis': 'الدبابيس الكهرمانية المرقّمة هي المواقع المسجّلة التي استُعير منها التقدير.',
  'map.note.terminalOnly': 'المستودع فقط مثبّت. لا توجد إحداثيات لـ {dropOff}، لذا لا يمكن رسم خط.',
  'map.note.dropOffOnly': 'نقطة التسليم فقط مثبّتة. لا توجد إحداثيات لـ {terminal}، لذا لا يمكن رسم خط.',
  'map.note.basisOnly': 'لا المستودع ولا نقطة التسليم مثبّتان. تُعرض مواقع الأدلة فقط.',
  'map.note.none': 'لا المستودع ولا نقطة التسليم مثبّتان على الخريطة، فلا شيء يُرسم.',
  'map.role.terminal': 'المستودع (نقطة الانطلاق)',
  'map.role.dropOff': 'نقطة التسليم (الوجهة)',
  'map.role.dropOffEst': 'نقطة التسليم (الوجهة) — لا يوجد ربط مسجّل',
  'map.role.otherTerminal': 'مستودع آخر، مسجّل إلى {dropOff}',
  'map.role.neighbour': 'نقطة تسليم مجاورة، مسجّلة من {terminal}',
  'map.pin.terminal': 'المستودع: {name}',
  'map.pin.dropOff': 'نقطة التسليم: {name}',
  'map.pin.evidence': 'دليل {n}: {name}',
  'map.straightTo': 'الخط المستقيم إلى {name}: {km} كم',
  'map.straightFrom': 'الخط المستقيم من المستودع: {km} كم',
  'map.straightLine': 'خط مستقيم',
  'map.notRoad': 'ليس مسار طريق',
  'routes.loading': 'جاري تحميل المسارات…',
  'routes.aria': 'المسار المعروض على الخريطة',
  'routes.best': 'أفضل رحلة لشاحناتنا',
  'routes.truck': 'مسار Valhalla للشاحنة',
  'routes.bestMissing': 'لا توجد رحلة كاملة بعد',
  'routes.truckMissing': 'غير متاح',
  'routes.bestBasis': 'اختيرت من بين {n} رحلة مطابقة للطريق.',
  'routes.bestBasisSetAside': 'اختيرت من بين {n} رحلة مطابقة للطريق؛ واستُبعدت {m} قراءة أقصر لأن فيها انقطاعات في إشارة GPS أو بدأ تسجيلها في منتصف الطريق، فهي ليست طرقاً أقصر.',
  'routes.truckRules': 'مسار Valhalla للشاحنة مسموح في كل الأوقات: تُطبَّق أبعاد الشاحنة ووزنها وحمولتها الخطرة والطرق المغلقة (محور 26 يوليو ونفقا الشهيد أحمد حمدي).',
  'routes.diffBest': 'المظلَّل على الخريطة: حيث تسلك شاحناتنا طريقاً غير مسار الشاحنة ({list}).',
  'routes.diffTruck': 'المظلَّل على الخريطة: حيث يسلك مسار الشاحنة طريقاً لا تسلكه شاحناتنا ({list}).',
  'routes.diffItem': '{n}: {km} كم',
  'routes.listSep': '، ',
  'routes.noDiff': 'المساران يسلكان الطرق نفسها طوال الطريق.',
  'routes.snapped': 'المساران مطابقان للطريق بواسطة Valhalla.',
  'routes.unavailable': 'تعذّر تحميل المسارات، لذا تظهر النقاط فقط.',
  'routes.noMap': 'الخريطة غير متاحة، لذا لا تُرسم المسارات.',
  'routes.none': 'لا يوجد مسار طريق لرسمه: يحتاج Valhalla إلى النقطتين، ولا توجد رحلة كاملة مسجّلة بعد.',
  'routes.diffLetters': 'أبج',
  'rv.title': 'المسار',
  'rv.timeStops': '{time} شاملة التوقفات',
  'rv.timeDrive': 'نحو {time} قيادة',
  'rv.bestSub': 'أقصر رحلة كاملة · {day}',
  'rv.truckSub': 'أفضل مسار مسموح لشاحنتنا في أي وقت',
  'rv.showing': 'المعروض الآن: {route}، {km} كم.',
  'roads.title': 'الطرق الرئيسية',
  'roads.aria': 'الطرق الرئيسية في {route}، بترتيب القيادة',
  'roads.terminal': 'المستودع',
  'roads.dropOff': 'نقطة التسليم',
  'roads.ref': 'الطريق رقم {ref}',
  'roads.refName': 'الطريق',
  'roads.refSr': 'رقم الطريق',
  'roads.unnamed': 'طريق بلا اسم على الخريطة',
  'roads.local': 'شوارع محلية',
  'roads.marker': '{n}: بداية {road}',
  'roads.hint': 'الأرقام على الخريطة تحدد بداية كل طريق (الطريق 1 يبدأ من المستودع). مرّر المؤشر فوق طريق أو انتقل إليه لتمييزه على الخريطة، واضغط عليه للتكبير.',
  'roads.whole': 'المسار كاملاً',
  'roads.unavailable': 'قائمة الطرق غير متاحة لهذا المسار، والخريطة ما زالت تعرضه.',
  'roads.source': '',
  'class.motorway': 'طريق سريع',
  'class.trunk': 'طريق رئيسي',
  'class.primary': 'طريق أساسي',
  'class.secondary': 'طريق ثانوي',
  'class.tertiary': 'طريق فرعي',
  'diff.title': 'أين يختلف المساران',
  'diff.best': 'تسلك شاحناتنا {list}.',
  'diff.truckInstead': 'أما مسار Valhalla للشاحنة فيسلك بدلاً منها {list}.',
  'diff.truck': 'يسلك مسار Valhalla للشاحنة {list}، ولا تسلكها شاحناتنا.',
  'diff.same': 'المساران يسلكان الطرق الرئيسية نفسها.',
  'diff.km': '{km} كم',
  'diff.more': '{n} غيرها',
  'list.sep': '، ',
  'list.and': ' و',
  'map.note.routes': 'المسافة بين النقطتين في خط مستقيم {km} كم.',
  'map.diff': 'طريق مختلف هنا لمسافة {km} كم',
  'map.betweenPins': '{km} كم بين النقطتين',
  'map.distanceNA': 'المسافة بين النقطتين غير متاحة',
  'map.evidence': 'دليل {n}',
  'map.recorded': 'مسجّل: {nums}',

  'note.fee.lead': '«الأجرة / الفئة» ليست سعراً.',
  'note.fee.body':
    'هي القيمة الخام المخزّنة مع ربط المسار. للشركات التي تعمل بالفئات هي رقم فئة؛ ولشركات الكيلومتر لا تُستخدم وقد تظهر 0. لا شيء في هذه الصفحة مسعّر بعملة — لا تقتبسها كمبلغ مالي.',

  'foot.live': 'بيانات مباشرة من قاعدة بيانات أبيكس؛ التقديرات معلّمة.',
  'health.checking': 'جارٍ فحص الخدمة…',
  'health.ok': 'الخدمة متصلة · {n} ربط مسجّل',
  'health.okNoCount': 'الخدمة متصلة',
  'health.degraded': 'الخدمة متدهورة · قاعدة البيانات {db}',
  'health.unreachable': 'الخدمة متدهورة · قاعدة البيانات غير متاحة',
  'health.unavailable': 'حالة الخدمة غير متاحة',

  'session.signedInAs': 'مسجّل الدخول باسم',
  'session.signOut': 'تسجيل الخروج',
};

const en: Messages = {
  'app.titleTab': 'Route fee lookup · Apex Transport',
  'app.pickerHeading': 'Choose a route',
  'app.resultHeading': 'Result',

  'field.company': 'Company',
  'field.terminal': 'Terminal',
  'field.dropOff': 'Drop-off',

  'ph.loadingCompanies': 'Loading companies…',
  'ph.chooseCompany': 'Choose a company',
  'ph.chooseCompanyFirst': 'Choose a company first',
  'ph.loadingTerminals': 'Loading terminals…',
  'ph.chooseTerminal': 'Choose a terminal',
  'ph.chooseTerminalFirst': 'Choose a terminal first',
  'ph.loadingDropOffs': 'Loading drop-offs…',
  'ph.chooseDropOff': 'Choose a drop-off',
  'ph.noCompanies': 'No companies found',
  'ph.noTerminals': 'No terminals for this company',
  'ph.noDropOffs': 'No drop-offs available',
  'ph.failCompanies': 'Could not load companies',
  'ph.failTerminals': 'Could not load terminals',
  'ph.failDropOffs': 'Could not load drop-offs',

  'cb.search': 'Search…',
  'cb.open': 'Open list',
  'map.openInGoogle': 'Open in Google Maps',
  'map.coords': 'Coordinates',
  'cb.close': 'Close',
  'cb.done': 'Done',
  'cb.noMatches': 'No matching results',
  'cb.noMatchesDropOff': 'No matching drop-off points',
  'cb.estimateOnly': 'estimate only',

  'group.recorded': 'Recorded from {terminal} ({n})',
  'group.estimateOnly': 'Not recorded from {terminal} — estimate only ({n})',

  'hint.companies': '{n} companies',
  'hint.companyMeta': '{t} terminals · {d} drop-offs · {m} recorded mappings',
  'hint.noCompanies': 'The database returned no companies.',
  'hint.terminals': '{n} terminals',
  'hint.terminalMeta': '{n} mapped drop-offs',
  'hint.notPinned': 'not pinned on the map',
  'hint.noTerminals': '{company} has no terminals in the database.',
  'hint.dropOffs': '{a} recorded',
  'hint.dropOffsEst': '{b} estimate only',
  'hint.noDropOffs': 'Nothing is mapped from {terminal}, and {company} has no other drop-offs to estimate from.',

  'err.network': 'Could not reach the server. Check the connection and try again.',
  'err.server': 'The service failed ({msg}). Try again in a moment.',
  'err.rejected': 'The request was rejected: {msg}.',
  'err.parse': 'The server returned an unreadable response.',
  'err.generic': 'Something went wrong.',
  'err.expired': 'Your session has expired. Taking you to sign in…',
  'err.unauthorized': 'You are not signed in, or your session has expired.',
  'err.unexpectedResult': 'Unexpected response from the service.',
  'err.unknownResultType': 'Unrecognised result type "{type}".',
  'btn.retry': 'Retry',
  'btn.tryAgain': 'Try again',

  'idle.all': 'Choose a company, terminal and drop-off above. The recorded distance and fee / band for that route will appear here.',
  'idle.terminal': 'Choose a terminal, then a drop-off.',
  'idle.dropOff': 'Choose a drop-off to see the recorded distance and fee / band for that route.',
  'loading.lookup': 'Looking up {terminal} → {dropOff}…',

  'result.failed': 'The route could not be looked up.',
  'result.companiesFailed': 'Companies could not be loaded.',
  'badge.failed': 'Request failed',
  'badge.exact': 'Recorded mapping',
  'badge.estimate': 'Estimate — no recorded mapping',
  'badge.unknown': 'No data',

  'route.to': 'to',
  'route.arrow': '→',

  'fig.distance': 'Distance',
  'fig.fee': 'Fee / band',
  'fig.estDistance': 'Estimated distance',
  'fig.estFee': 'Estimated fee / band',
  'fig.approx': 'approximately',
  'fig.notRecorded': 'not recorded',
  'fig.withheld': 'withheld',
  'unit.km': 'km',
  'unit.hours': '{h} h',
  'unit.minutes': '{m} min',
  'unit.hoursMinutes': '{h} h {m} min',

  'est.lede':
    'There is no fee mapping from {terminal} to {dropOff}. The figures below are inferred from other recorded routes. Check them before relying on them.',
  'est.method': 'Method:',
  'est.sourceDetail': 'Source detail (English, as returned by the service)',
  'est.foot': 'Nothing on this card is a recorded value. It is a reasoned guess from the mappings listed as evidence.',

  'conf.high': 'High confidence',
  'conf.medium': 'Medium confidence',
  'conf.low': 'Low confidence',
  'conf.unknown': 'Confidence unknown',

  'method.nearby_drop_off': 'Nearby drop-off, same terminal',
  'method.same_drop_off_other_terminal': 'Same drop-off, different terminal',
  'method.company_distance_ratio': 'Scaled straight-line distance',
  'method.similar_name': 'Similar name',
  'methodDesc.nearby_drop_off': 'Another drop-off physically close to this one is mapped from the same terminal. Strongest signal.',
  'methodDesc.same_drop_off_other_terminal': 'This exact drop-off is mapped from a different terminal of the same company.',
  'methodDesc.company_distance_ratio':
    "No close neighbour. The straight-line distance was scaled by this company's typical road/straight-line ratio, then the fee was read off its distance-to-fee curve.",
  'methodDesc.similar_name': 'Coordinates are missing, but a drop-off mapped from this terminal has a near-identical name.',

  'cross.title': 'Cross-check: company distance → fee curve',
  'cross.none': 'No distance-band cross-check is available for this company at this distance.',
  'cross.curvePuts': "{company}'s own distance→fee curve puts ≈{km} km at fee / band",
  'cross.noFee': '. The estimate above carries no fee of its own.',
  'cross.agree': 'agrees with the estimate.',
  'cross.disagree': 'Disagreement.',
  'cross.butEstimate': ', but the estimate says',
  'cross.treat': '. Treat the fee / band as unresolved and check the evidence below.',

  'driven.title': 'Driven by our trucks',
  'driven.loading': 'Checking the trip audit…',
  'driven.typical': 'Typical trip',
  'driven.range': 'most trips {low}–{high} km',
  'driven.count': 'Audited trips: {n} · {days}',
  'driven.agrees': 'Close to the recorded {km} km (a difference of {diffKm} km, {pct}%).',
  'driven.longer':
    'Trucks drive {pct}% more than the recorded {km} km ({diffKm} km more). The recorded distance may be too short.',
  'driven.shorter':
    'Trucks drive {pct}% less than the recorded {km} km ({diffKm} km less). Check the recorded distance.',
  'driven.tooFew': 'Too few trips so far to compare with the recorded distance.',
  'driven.noRecorded': 'There is no recorded distance for this route to compare with.',
  'driven.noTrips': 'No audited trip has driven straight from this terminal to this drop-off yet.',
  'driven.unavailable': "The trip audit couldn't be reached, so driven km aren't shown.",
  'driven.how':
    "From the trucks' GPS: the first leg of each trip, straight from the terminal to this drop-off, with no garage stop.",

  'basis.title': 'Supporting evidence ({n})',
  'basis.recorded': 'Recorded',
  'basis.feeBand': 'fee / band {fee}',

  'unknown.fallback': 'No mapping exists for this route and nothing could be estimated.',
  'unknown.muted':
    'There is no recorded distance or fee / band for this route, and no nearby mapping to estimate from. No figure is shown rather than a misleading one.',

  'map.title': 'Map',
  'map.loading': 'Loading map…',
  'map.failed': 'The map could not be loaded. The figures above are unaffected.',
  'map.tiles': 'Map tiles could not be loaded. The figures above are unaffected.',
  'map.aria': 'Map of the route (supplementary; the figures above are authoritative)',
  'map.note.both': 'The dashed line is the {km} km straight line between the two pins, not a road route.',
  'map.note.bothNoKm': 'The dashed line is the straight line between the two pins, not a road route.',
  'map.note.basis': 'Numbered amber pins are the recorded locations the estimate was borrowed from.',
  'map.note.terminalOnly': 'Only the terminal is pinned. {dropOff} has no coordinates, so no line can be drawn.',
  'map.note.dropOffOnly': 'Only the drop-off is pinned. {terminal} has no coordinates, so no line can be drawn.',
  'map.note.basisOnly': 'Neither the terminal nor the drop-off is pinned. Only the evidence locations can be shown.',
  'map.note.none': 'Neither the terminal nor the drop-off is pinned on the map, so there is nothing to plot.',
  'map.role.terminal': 'Terminal (origin)',
  'map.role.dropOff': 'Drop-off (destination)',
  'map.role.dropOffEst': 'Drop-off (destination) — no recorded mapping',
  'map.role.otherTerminal': 'other terminal, recorded to {dropOff}',
  'map.role.neighbour': 'neighbouring drop-off, recorded from {terminal}',
  'map.pin.terminal': 'Terminal: {name}',
  'map.pin.dropOff': 'Drop-off: {name}',
  'map.pin.evidence': 'Evidence {n}: {name}',
  'map.straightTo': 'Straight line to {name}: {km} km',
  'map.straightFrom': 'Straight line from terminal: {km} km',
  'map.straightLine': 'Straight line',
  'map.notRoad': 'Not a road route',
  'routes.loading': 'Finding the routes…',
  'routes.aria': 'Route shown on the map',
  'routes.best': "Our trucks' best trip",
  'routes.truck': 'Valhalla truck route',
  'routes.bestMissing': 'no complete trip yet',
  'routes.truckMissing': 'unavailable',
  'routes.bestBasis': 'Picked from {n} road-matched trips.',
  'routes.bestBasisSetAside': 'Picked from {n} road-matched trips; {m} shorter readings had GPS gaps or started part-way, not shorter roads, and are set aside.',
  'routes.truckRules': "Valhalla's truck route is legal at any hour: truck size, weight, hazmat and the closed roads (26th of July, the Ahmed Hamdi tunnels) are all applied.",
  'routes.diffBest': 'Highlighted: where our trucks take a different road from the truck route ({list}).',
  'routes.diffTruck': "Highlighted: where the truck route takes a road our trucks don't ({list}).",
  'routes.diffItem': '{n}: {km} km',
  'routes.listSep': ', ',
  'routes.noDiff': 'The two routes take the same roads all the way.',
  'routes.snapped': 'Both routes are snapped to the road by Valhalla.',
  'routes.unavailable': "The routes couldn't be loaded, so only the pins are shown.",
  'routes.noMap': "The map isn't available, so the routes aren't drawn.",
  'routes.none': 'No road route to draw: Valhalla needs both pins, and no complete trip has been recorded yet.',
  'routes.diffLetters': 'ABC',
  'rv.title': 'The route',
  'rv.timeStops': '{time} incl. stops',
  'rv.timeDrive': 'about {time} driving',
  'rv.bestSub': 'Shortest complete drive · {day}',
  'rv.truckSub': 'Best legal route for our tanker, any hour',
  'rv.showing': 'Showing {route}: {km} km.',
  'roads.title': 'Major roads',
  'roads.aria': 'Major roads on {route}, in driving order',
  'roads.terminal': 'Terminal',
  'roads.dropOff': 'Drop-off',
  'roads.ref': 'Road {ref}',
  'roads.refName': 'Road',
  'roads.refSr': 'road number',
  'roads.unnamed': 'Road with no name on the map',
  'roads.local': 'Local streets',
  'roads.marker': '{n}: {road} begins',
  'roads.hint': 'Numbers on the map mark where each road begins (road 1 starts at the terminal). Hover over or focus a road to highlight it on the map; select it to zoom in.',
  'roads.whole': 'Whole route',
  'roads.unavailable': "The road list isn't available for this route; the map still shows it.",
  'roads.source': 'Road names are from OpenStreetMap; where no English name is mapped, the Arabic one is shown.',
  'class.motorway': 'motorway',
  'class.trunk': 'trunk road',
  'class.primary': 'primary road',
  'class.secondary': 'secondary road',
  'class.tertiary': 'tertiary road',
  'diff.title': 'Where the routes differ',
  'diff.best': 'Our trucks take {list}.',
  'diff.truckInstead': 'The Valhalla truck route takes {list} instead.',
  'diff.truck': "The Valhalla truck route takes {list}, which our trucks don't.",
  'diff.same': 'Both routes take the same major roads.',
  'diff.km': '{km} km',
  'diff.more': '{n} more',
  'list.sep': ', ',
  'list.and': ' and ',
  'map.note.routes': 'The pins are {km} km apart in a straight line.',
  'map.diff': 'A different road here for {km} km',
  'map.betweenPins': '{km} km between the two pins',
  'map.distanceNA': 'Distance between pins not available',
  'map.evidence': 'Evidence {n}',
  'map.recorded': 'Recorded: {nums}',

  'note.fee.lead': '“Fee / band” is not a price.',
  'note.fee.body':
    'It is the raw value stored against the route mapping. For banded companies it is a band number; for per-kilometre companies it is unused and may show 0. Nothing on this page is priced in currency — do not quote it as money.',

  'foot.live': 'Live from the Apex database; estimates are marked.',
  'health.checking': 'Checking service…',
  'health.ok': 'Service connected · {n} recorded mappings',
  'health.okNoCount': 'Service connected',
  'health.degraded': 'Service degraded · database {db}',
  'health.unreachable': 'Service degraded · database unreachable',
  'health.unavailable': 'Service status unavailable',

  'session.signedInAs': 'Signed in as',
  'session.signOut': 'Sign out',
};

const TABLES: Record<Lang, Messages> = { ar, en };

/** The built-in string tables (read-only; pass `strings` to mountFeeFinder to override). */
export const messages: Readonly<Record<Lang, Readonly<Messages>>> = TABLES;

export function isLang(v: unknown): v is Lang {
  return v === 'ar' || v === 'en';
}

/**
 * A `t(key, vars)` for one language: looks `key` up (overrides first),
 * interpolating `{name}` placeholders. Falls back to English, then the key.
 */
export function translator(lang: Lang, overrides: MessageOverrides = {}): Translate {
  const own = overrides[lang] ?? {};
  const enOwn = overrides.en ?? {};
  return (key, vars) => {
    let s = own[key] ?? TABLES[lang][key] ?? enOwn[key] ?? en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) s = s.split(`{${k}}`).join(String(v));
    }
    return s;
  };
}
