"""Writes app/src/main/assets/cities.js: python tools/make_cities.py cities15000.txt
Coordinates and time zones come from GeoNames (https://download.geonames.org/export/dump/, CC BY 4.0); the Arabic names are ours.
Two towns missing from that file (Maarrat al-Numan, Duzce) carry their coordinates here."""
import sys, json, pathlib
LIST = """
SY سوريا|دمشق=Damascus|حلب=Aleppo|حمص=Homs|حماة=Hamah|اللاذقية=Latakia|طرطوس=Tartus|إدلب=Idlib|درعا=Dar`a|السويداء=As-Suwayda|دير الزور=Deir ez-Zor|الرقة=Ar Raqqah|الحسكة=Al-Hasakah|القامشلي=Al Qamishli|منبج=Manbij|الباب=Al Bab|أعزاز=A`zaz|عفرين=`Afrin|جبلة=Jablah|بانياس=Baniyas|تدمر=Tadmur|سلمية=As Salamiyah|دوما=Douma|داريا=Darayya|معرة النعمان=35.64,36.67,Asia/Damascus|جسر الشغور=Jisr ash Shughur|النبك=An Nabk|الزبداني=Az Zabadani|الميادين=Al Mayadin
TR تركيا|إسطنبول=Istanbul|أنقرة=Ankara|إزمير=Izmir|بورصة=Bursa|أنطاليا=Antalya|أضنة=Adana|غازي عنتاب=Gaziantep|قونية=Konya|شانلي أورفا=Sanliurfa|مرسين=Mersin|هاتاي (أنطاكيا)=Antakya|إسكندرون=Iskenderun|الريحانية=Reyhanli|كيليس=Kilis|قهرمان مرعش=Kahramanmaras|قيصري=Kayseri|ديار بكر=Diyarbakir|ماردين=Mardin|ملاطية=Malatya|سامسون=Samsun|طرابزون=Trabzon|إسكي شهر=Eskisehir|دنيزلي=Denizli|سكاريا=Adapazari|إزميت=Izmit|غبزة=Gebze|يالوفا=Yalova|أرضروم=Erzurum|فان=Van|باتمان=Batman|إلازيغ=Elazig|سيواس=Sivas|عثمانية=Osmaniye|أدي يامان=Adiyaman|طرسوس=Tarsus|ألانيا=Alanya|موغلا=Mugla|أيدن=Aydin|مانيسا=Manisa|بالق أسير=Balikesir|تكيرداغ=Tekirdag|أدرنة=Edirne|جناق قلعة=Canakkale|بولو=Bolu|دوزجه=40.84,31.16,Europe/Istanbul|كوتاهية=Kutahya|أفيون=Afyonkarahisar|إسبرطة=Isparta|أقصراي=Aksaray|نيغدة=Nigde|نوشهر=Nevsehir|كرمان=Karaman|يوزغات=Yozgat|تشوروم=Corum|توقات=Tokat|أماسيا=Amasya|أوردو=Ordu|غيرسون=Giresun|ريزا=Rize|كارابوك=Karabuk|زونغولداك=Zonguldak|قسطموني=Kastamonu|كرك قلعة=Kirikkale|كرشهير=Kirsehir|سيرت=Siirt|شرناق=Sirnak|الجزيرة (جزرة)=Cizre|بينغول=Bingol|موش=Mus|بدليس=Bitlis|أغري=Agri|كارس=Kars|إغدير=Igdir|أرزينجان=Erzincan|أوشاك=Usak
SA السعودية|مكة المكرمة=Mecca|المدينة المنورة=Medina|الرياض=Riyadh|جدة=Jeddah|الدمام=Dammam|الطائف=Ta'if|تبوك=Tabuk|بريدة=Buraydah|حائل=Ha'il|أبها=Abha|خميس مشيط=Khamis Mushait|نجران=Najran|جازان=Jizan|الهفوف (الأحساء)=Al Hufuf|الجبيل=Al Jubayl|ينبع=Yanbu|عرعر=Arar|سكاكا=Sakaka
EG مصر|القاهرة=Cairo|الإسكندرية=Alexandria|الجيزة=Giza|بورسعيد=Port Said|السويس=Suez|الإسماعيلية=Ismailia|المنصورة=Al Mansurah|طنطا=Tanda|الزقازيق=Zagazig|أسيوط=Asyut|سوهاج=Sohag|الأقصر=Luxor|أسوان=Aswan|الفيوم=Al Fayyum|المنيا=Al Minya|دمياط=Damietta|الغردقة=Hurghada|العريش=Arish
PS فلسطين|القدس=Jerusalem@IL|غزة=Gaza|خان يونس=Khan Yunis|رفح=Rafah|الخليل=Hebron|نابلس=Nablus|رام الله=Ramallah|جنين=Janin|طولكرم=Tulkarm|بيت لحم=Bethlehem|حيفا=Haifa@IL|يافا=Yafo@IL|الناصرة=Nazareth@IL
JO الأردن|عمّان=Amman|إربد=Irbid|الزرقاء=Zarqa|العقبة=Aqaba|المفرق=Mafraq
LB لبنان|بيروت=Beirut|طرابلس=Tripoli|صيدا=Sidon|صور=Tyre|بعلبك=Baalbek|زحلة=Zahle
IQ العراق|بغداد=Baghdad|البصرة=Basrah|الموصل=Mosul|أربيل=Erbil|كركوك=Kirkuk|السليمانية=Sulaymaniyah|النجف=Najaf|كربلاء=Karbala|الرمادي=Ramadi|دهوك=Dihok|الناصرية=Nasiriyah
KW الكويت|مدينة الكويت=Kuwait City
QA قطر|الدوحة=Doha
BH البحرين|المنامة=Manama
AE الإمارات|دبي=Dubai|أبوظبي=Abu Dhabi|الشارقة=Sharjah|العين=Al Ain City|عجمان=Ajman City|رأس الخيمة=Ras Al Khaimah City|الفجيرة=Al Fujairah City
OM عُمان|مسقط=Muscat|صلالة=Salalah|صحار=Sohar|نزوى=Nizwa
YE اليمن|صنعاء=Sanaa|عدن=Aden|تعز=Ta`izz|الحديدة=Al Hudaydah|المكلا=Al Mukalla|إب=Ibb
SD السودان|الخرطوم=Khartoum|أم درمان=Omdurman|بورتسودان=Port Sudan|ود مدني=Wad Medani|نيالا=Nyala
LY ليبيا|طرابلس الغرب=Tripoli|بنغازي=Benghazi|مصراتة=Misratah|سبها=Sabha|طبرق=Tobruk
TN تونس|تونس العاصمة=Tunis|صفاقس=Sfax|سوسة=Sousse|القيروان=Kairouan|قابس=Gabes|بنزرت=Bizerte
DZ الجزائر|الجزائر العاصمة=Algiers|وهران=Oran|قسنطينة=Constantine|عنابة=Annaba|سطيف=Setif|البليدة=Blida|باتنة=Batna|تلمسان=Tlemcen|بسكرة=Biskra|ورقلة=Ouargla
MA المغرب|الرباط=Rabat|الدار البيضاء=Casablanca|فاس=Fes|مراكش=Marrakesh|طنجة=Tangier|أكادير=Agadir|مكناس=Meknes|وجدة=Oujda|تطوان=Tetouan
MR موريتانيا|نواكشوط=Nouakchott|نواذيبو=Nouadhibou
SO الصومال|مقديشو=Mogadishu|هرجيسا=Hargeysa
DJ جيبوتي|جيبوتي=Djibouti
KM جزر القمر|موروني=Moroni
DE ألمانيا|برلين=Berlin|هامبورغ=Hamburg|ميونخ=Munich|كولونيا=Koeln|فرانكفورت=Frankfurt am Main|شتوتغارت=Stuttgart|دوسلدورف=Duesseldorf|دورتموند=Dortmund|إيسن=Essen|لايبزيغ=Leipzig|بريمن=Bremen|درسدن=Dresden|هانوفر=Hannover|نورنبرغ=Nuernberg|بون=Bonn|مانهايم=Mannheim
AT النمسا|فيينا=Vienna|غراتس=Graz|لينتس=Linz|سالزبورغ=Salzburg|إنسبروك=Innsbruck
CH سويسرا|زيورخ=Zuerich|جنيف=Geneve|برن=Bern|بازل=Basel
NL هولندا|أمستردام=Amsterdam|روتردام=Rotterdam|لاهاي=The Hague|أوتريخت=Utrecht|آيندهوفن=Eindhoven
BE بلجيكا|بروكسل=Brussels|أنتويرب=Antwerpen|لييج=Liege
FR فرنسا|باريس=Paris|مرسيليا=Marseille|ليون=Lyon|تولوز=Toulouse|نيس=Nice|ستراسبورغ=Strasbourg|ليل=Lille|بوردو=Bordeaux|نانت=Nantes
GB بريطانيا|لندن=London|برمنغهام=Birmingham|مانشستر=Manchester|ليدز=Leeds|برادفورد=Bradford|غلاسكو=Glasgow|إدنبرة=Edinburgh|كارديف=Cardiff|ليفربول=Liverpool|شيفيلد=Sheffield|ليستر=Leicester|بلفاست=Belfast
IE أيرلندا|دبلن=Dublin
SE السويد|ستوكهولم=Stockholm|غوتنبرغ=Goeteborg|مالمو=Malmoe|أوبسالا=Uppsala|أوميو=Umea
NO النرويج|أوسلو=Oslo|برغن=Bergen|تروندهايم=Trondheim|ترومسو=Tromso
DK الدنمارك|كوبنهاغن=Copenhagen|آرهوس=Arhus|أودنسه=Odense
FI فنلندا|هلسنكي=Helsinki
IS أيسلندا|ريكيافيك=Reykjavik
ES إسبانيا|مدريد=Madrid|برشلونة=Barcelona|فالنسيا=Valencia|إشبيلية=Sevilla|غرناطة=Granada|مالقة=Malaga
PT البرتغال|لشبونة=Lisbon|بورتو=Porto
IT إيطاليا|روما=Rome|ميلانو=Milan|تورينو=Turin|نابولي=Naples|بولونيا=Bologna
GR اليونان|أثينا=Athens|سالونيك=Thessaloniki
CY قبرص|نيقوسيا=Nicosia|ليماسول=Limassol
BG بلغاريا|صوفيا=Sofia
RO رومانيا|بوخارست=Bucharest
HU المجر|بودابست=Budapest
PL بولندا|وارسو=Warsaw|كراكوف=Krakow
CZ التشيك|براغ=Prague
UA أوكرانيا|كييف=Kyiv
RU روسيا|موسكو=Moscow|سانت بطرسبرغ=Saint Petersburg|قازان=Kazan|غروزني=Groznyy
BA البوسنة والهرسك|سراييفو=Sarajevo
AL ألبانيا|تيرانا=Tirana
XK كوسوفو|بريشتينا=Pristina
MK مقدونيا الشمالية|سكوبيه=Skopje
RS صربيا|بلغراد=Belgrade
AZ أذربيجان|باكو=Baku
GE جورجيا|تبليسي=Tbilisi|باتومي=Batumi
AM أرمينيا|يريفان=Yerevan
IR إيران|طهران=Tehran|مشهد=Mashhad|أصفهان=Isfahan|شيراز=Shiraz|تبريز=Tabriz|الأهواز=Ahvaz
AF أفغانستان|كابل=Kabul|هرات=Herat|قندهار=Kandahar
PK باكستان|إسلام آباد=Islamabad|كراتشي=Karachi|لاهور=Lahore|بيشاور=Peshawar
IN الهند|دلهي=Delhi|مومباي=Mumbai|حيدر آباد=Hyderabad|بنغالور=Bengaluru|كلكتا=Kolkata
BD بنغلاديش|دكا=Dhaka|شيتاغونغ=Chittagong
LK سريلانكا|كولومبو=Colombo
MV المالديف|ماليه=Male
KZ كازاخستان|ألماتي=Almaty|أستانا=Astana
UZ أوزبكستان|طشقند=Tashkent|سمرقند=Samarkand|بخارى=Bukhara
TJ طاجيكستان|دوشنبه=Dushanbe
KG قرغيزستان|بيشكيك=Bishkek
TM تركمانستان|عشق آباد=Ashgabat
CN الصين|بكين=Beijing|شنغهاي=Shanghai|قوانغتشو=Guangzhou|أورومتشي=Urumqi|إيوو=Yiwu
HK هونغ كونغ|هونغ كونغ=Hong Kong
JP اليابان|طوكيو=Tokyo|أوساكا=Osaka
KR كوريا الجنوبية|سيول=Seoul
MY ماليزيا|كوالالمبور=Kuala Lumpur|جورج تاون (بينانغ)=George Town
SG سنغافورة|سنغافورة=Singapore
ID إندونيسيا|جاكرتا=Jakarta|سورابايا=Surabaya|باندونغ=Bandung|ميدان=Medan|ماكاسار=Makassar
BN بروناي|بندر سري بكاوان=Bandar Seri Begawan
TH تايلاند|بانكوك=Bangkok
PH الفلبين|مانيلا=Manila|دافاو=Davao
AU أستراليا|سيدني=Sydney|ملبورن=Melbourne|بيرث=Perth|بريزبن=Brisbane|أديلايد=Adelaide
NZ نيوزيلندا|أوكلاند=Auckland
US الولايات المتحدة|نيويورك=New York City|لوس أنجلوس=Los Angeles|شيكاغو=Chicago|هيوستن=Houston|دالاس=Dallas|واشنطن=Washington|ديترويت=Detroit|ديربورن=Dearborn|فيلادلفيا=Philadelphia|أتلانتا=Atlanta|ميامي=Miami|بوسطن=Boston|سان فرانسيسكو=San Francisco|سان دييغو=San Diego|سياتل=Seattle|دنفر=Denver|فينيكس=Phoenix|مينيابوليس=Minneapolis
CA كندا|تورونتو=Toronto|مونتريال=Montreal|فانكوفر=Vancouver|أوتاوا=Ottawa|كالغاري=Calgary|إدمونتون=Edmonton|وينيبيغ=Winnipeg|هاليفاكس=Halifax|ميسيساغا=Mississauga
MX المكسيك|مكسيكو سيتي=Mexico City
BR البرازيل|ساو باولو=Sao Paulo|ريو دي جانيرو=Rio de Janeiro
AR الأرجنتين|بوينس آيرس=Buenos Aires
CL تشيلي|سانتياغو=Santiago
CO كولومبيا|بوغوتا=Bogota
VE فنزويلا|كاراكاس=Caracas
ZA جنوب أفريقيا|كيب تاون=Cape Town|جوهانسبرغ=Johannesburg|ديربان=Durban
NG نيجيريا|لاغوس=Lagos|أبوجا=Abuja|كانو=Kano
SN السنغال|داكار=Dakar
ML مالي|باماكو=Bamako
NE النيجر|نيامي=Niamey
TD تشاد|نجامينا=N'Djamena
GH غانا|أكرا=Accra
CI ساحل العاج|أبيدجان=Abidjan
ET إثيوبيا|أديس أبابا=Addis Ababa
ER إريتريا|أسمرة=Asmara
KE كينيا|نيروبي=Nairobi|مومباسا=Mombasa
TZ تنزانيا|دار السلام=Dar es Salaam|زنجبار=Zanzibar
UG أوغندا|كمبالا=Kampala
"""
rows = {}
for line in open(sys.argv[1], encoding='utf8'):
    f = line.rstrip('\n').split('\t')
    rows.setdefault(f[8], []).append((f[1], f[2], f[3].split(','), float(f[4]), float(f[5]), int(f[14]), f[17]))
norm = lambda s: ''.join(c for c in s.lower() if c.isalnum())
zones, out, bad = [], [], []
for line in LIST.strip().splitlines():
    head, *cities = line.split('|')
    cc, country = head.split(' ', 1)
    group = []
    for c in cities:
        ar, en = c.split('=')
        if ',' in en:
            lat, lon, tz = en.split(',')
            if tz not in zones: zones.append(tz)
            group.append([ar, float(lat), float(lon), zones.index(tz)]); continue
        en, _, other = en.partition('@')
        pool, key = rows.get(other or cc, []), norm(en)
        hit = [r for r in pool if key in (norm(r[0]), norm(r[1]))] or [r for r in pool if key in map(norm, r[2])]
        if not hit:
            bad.append(cc + ' ' + en); continue
        r = max(hit, key=lambda r: r[5])
        tz = {'Europe/Kyiv': 'Europe/Kiev'}.get(r[6], r[6])  # older WebViews only know the old name
        if tz not in zones: zones.append(tz)
        group.append([ar, round(r[3], 2), round(r[4], 2), zones.index(tz)])
        if '-v' in sys.argv: print(cc, en, r[0], r[3], r[4], r[5], r[6])
    out.append([cc, country, group])
if bad: sys.exit('not found: ' + ', '.join(bad))
js = lambda v: json.dumps(v, ensure_ascii=False, separators=(',', ':'))
path = pathlib.Path(__file__).resolve().parents[1] / 'app/src/main/assets/cities.js'
path.write_text("'use strict'\n/* Generated by tools/make_cities.py. Coordinates and time zones: GeoNames, CC BY 4.0. */\nconst ZONES=" + js(zones) + ",\nCOUNTRIES=[\n" + ',\n'.join(map(js, out)) + "\n]\n", encoding='utf8', newline='\n')
print(sum(len(g[2]) for g in out), 'cities,', len(zones), 'zones,', path.stat().st_size, 'bytes')
