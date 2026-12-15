/**
 * Short real-world knowledge cards (EN + TH), each with a verified source (checked 2026-12-15).
 * Game items themselves are fictional collectibles; cards describe the real topic they are inspired by.
 * Items without a verifiable real-world topic (relic core, royal artifact, crystal) intentionally have no card.
 */
import type { CityId } from '../shared/protocol';
import { itemId } from './config';

export interface Fact { id: string; icon: string; title: string; en: string; th: string; sources: { label: string; url: string }[] }

export const ITEM_FACTS: Record<number, Fact> = {
  [itemId('fossil_fragment')]: {
    id: 'item-fossil_fragment', icon: '🦴', title: 'What is a fossil?',
    en: 'Fossils are evidence of past life preserved in rock: body parts such as bones and shells, or traces such as footprints. They are found almost only in sedimentary rock, because remains must be buried quickly before they rot away.',
    th: 'ฟอสซิลคือร่องรอยของสิ่งมีชีวิตในอดีตที่เก็บรักษาไว้ในหิน อาจเป็นชิ้นส่วนร่างกาย เช่น กระดูก เปลือกหอย หรือร่องรอย เช่น รอยเท้า ส่วนใหญ่พบในหินตะกอน เพราะซากต้องถูกฝังกลบอย่างรวดเร็วก่อนจะเน่าสลาย',
    sources: [{ label: 'US National Park Service — What is a Fossil?', url: 'https://www.nps.gov/subjects/fossils/what-is-a-fossil.htm' }, { label: 'USGS — Fossils, Rocks, and Time', url: 'https://pubs.usgs.gov/gip/fossils/fossils-rocks.html' }],
  },
  [itemId('dinosaur_tooth')]: {
    id: 'item-dinosaur_tooth', icon: '🦷', title: 'Why dinosaur teeth are common',
    en: 'Dinosaurs grew new teeth throughout their lives and shed the old ones. Because so many teeth were dropped, teeth are among the most common dinosaur fossils — some sites have many teeth but few bones.',
    th: 'ไดโนเสาร์ผลัดฟันใหม่ได้ตลอดชีวิต ฟันเก่าที่หลุดร่วงจึงมีจำนวนมาก ทำให้ฟันเป็นฟอสซิลไดโนเสาร์ที่พบบ่อยที่สุดอย่างหนึ่ง บางแหล่งพบฟันมากแต่แทบไม่พบกระดูก',
    sources: [{ label: 'Wikipedia — Dinosaur tooth', url: 'https://en.wikipedia.org/wiki/Dinosaur_tooth' }, { label: 'Smithsonian — Some dinosaurs grew new teeth every couple of months', url: 'https://www.smithsonianmag.com/smart-news/some-dinosaurs-grew-new-teeth-every-couple-of-months-13945737/' }],
  },
  [itemId('dinosaur_skull')]: {
    id: 'item-dinosaur_skull', icon: '💀', title: 'Why skulls are rare finds',
    en: 'Dinosaur skulls are made of light, thin bones that are easily crushed or scattered before they can fossilize. Thick bones like leg bones survive far more often, so a complete skull is a special find.',
    th: 'กะโหลกไดโนเสาร์ประกอบด้วยกระดูกบางและเบา จึงแตกหักหรือกระจัดกระจายได้ง่ายก่อนจะกลายเป็นฟอสซิล ต่างจากกระดูกหนา ๆ อย่างกระดูกขา กะโหลกที่สมบูรณ์จึงเป็นการค้นพบที่หายาก',
    sources: [{ label: 'US National Park Service — Dinosaur skulls', url: 'https://home.nps.gov/articles/000/dinosaur-skulls.htm' }, { label: 'NPR — Missing dinosaur skulls', url: 'https://www.npr.org/2001/10/01/1130612/missing-dinosaur-skulls' }],
  },
  [itemId('ancient_pottery')]: {
    id: 'item-ancient_pottery', icon: '🏺', title: 'Pottery tells time',
    en: 'Broken pottery (called sherds) hardly decays, so it is often the most common find at a dig. Pottery styles changed over time, so archaeologists use sherds to help date the soil layers they come from.',
    th: 'เศษภาชนะดินเผาแทบไม่ผุพัง จึงมักเป็นสิ่งที่พบมากที่สุดในแหล่งขุดค้น และเพราะรูปแบบภาชนะเปลี่ยนไปตามยุคสมัย นักโบราณคดีจึงใช้เศษภาชนะช่วยระบุอายุของชั้นดินที่พบ',
    sources: [{ label: 'Wikipedia — Sherd (glossary of archaeology)', url: 'https://en.wikipedia.org/wiki/Glossary_of_archaeology' }, { label: 'Buckinghamshire Heritage Portal — Pottery', url: 'https://heritageportal.buckinghamshire.gov.uk/Theme/TBC180' }],
  },
  [itemId('golden_ornament')]: {
    id: 'item-golden_ornament', icon: '📿', title: 'Why gold stays shiny',
    en: 'Pure gold barely reacts with oxygen, so it does not rust or tarnish — gold objects can stay bright after centuries underground. Gold mixed with other metals (alloys) can still corrode.',
    th: 'ทองคำบริสุทธิ์แทบไม่ทำปฏิกิริยากับออกซิเจน จึงไม่เป็นสนิมหรือหมอง วัตถุทองคำจึงยังเงางามได้แม้ถูกฝังดินมานานหลายร้อยปี แต่ทองที่ผสมโลหะอื่นยังสามารถผุกร่อนได้',
    sources: [{ label: 'Science News — Physics explains why gold stays pristine', url: 'https://www.sciencenews.org/article/physics-explains-gold-shiny-oxidize' }, { label: 'AIC — Corrosion chemistry of gilded silver and copper', url: 'https://resources.culturalheritage.org/osg-postprints/v03/selwyn/' }],
  },
  [itemId('ancient_coin')]: {
    id: 'item-ancient_coin', icon: '🪙', title: 'Siam’s “bullet money”',
    en: 'Old Siam used pod duang (“bullet money”): small bent lumps of silver made to weights in the baht system. Their earliest common use dates to the Sukhothai Kingdom, and they stayed in use until 1904.',
    th: 'สยามในอดีตใช้ "พดด้วง" คือก้อนเงินขดงอขนาดเล็กที่ทำตามน้ำหนักในระบบบาท เริ่มใช้แพร่หลายตั้งแต่สมัยสุโขทัย และใช้ต่อมาจนถึงปี พ.ศ. 2447 (ค.ศ. 1904)',
    sources: [{ label: 'Wikipedia — Bullet money (Pod duang)', url: 'https://en.wikipedia.org/wiki/Bullet_money' }, { label: 'Wikipedia — History of Thai money', url: 'https://en.wikipedia.org/wiki/History_of_Thai_money' }],
  },
};

export const CITY_FACTS: Record<CityId, Fact> = {
  1: {
    id: 'city-1', icon: '🦕', title: 'Khon Kaen — dinosaur country',
    en: 'Thailand’s first dinosaur bone was found in the Phu Wiang area of Khon Kaen by a geologist from the Department of Mineral Resources. The long-necked sauropod Phuwiangosaurus sirindhornae (described in 1994, about 15–20 m long) is named after Phu Wiang and Princess Maha Chakri Sirindhorn.',
    th: 'กระดูกไดโนเสาร์ชิ้นแรกของไทยพบที่บริเวณภูเวียง จังหวัดขอนแก่น โดยนักธรณีวิทยาของกรมทรัพยากรธรณี ไดโนเสาร์คอยาว ภูเวียงโกซอรัส สิรินธรเน (ตั้งชื่อปี 1994 ยาวราว 15–20 เมตร) ได้ชื่อตามภูเวียงและสมเด็จพระกนิษฐาธิราชเจ้า กรมสมเด็จพระเทพรัตนราชสุดาฯ',
    sources: [{ label: 'Wikipedia — Phuwiangosaurus', url: 'https://en.wikipedia.org/wiki/Phuwiangosaurus' }, { label: 'Wikipedia — Phu Wiang National Park', url: 'https://en.wikipedia.org/wiki/Phu_Wiang_National_Park' }],
  },
  2: {
    id: 'city-2', icon: '🛕', title: 'Ayutthaya — a World Heritage city',
    en: 'Founded around 1350, Ayutthaya became the second Siamese capital after Sukhothai. Its ruins are protected as the UNESCO World Heritage site “Historic City of Ayutthaya”, inscribed in 1991.',
    th: 'อยุธยาก่อตั้งราวปี ค.ศ. 1350 เป็นราชธานีแห่งที่สองของสยามต่อจากสุโขทัย ปัจจุบันซากโบราณสถานได้รับการขึ้นทะเบียนเป็นมรดกโลกของ UNESCO ในชื่อ "นครประวัติศาสตร์พระนครศรีอยุธยา" เมื่อปี 1991',
    sources: [{ label: 'UNESCO World Heritage Centre — Historic City of Ayutthaya', url: 'https://whc.unesco.org/en/list/576' }],
  },
  3: {
    id: 'city-3', icon: '🏙️', title: 'Bangkok — capital since 1782',
    en: 'King Rama I moved the capital from Thonburi to the east bank of the Chao Phraya River. Bangkok’s official founding date is 21 April 1782, when the City Pillar was consecrated.',
    th: 'รัชกาลที่ 1 ทรงย้ายราชธานีจากธนบุรีมายังฝั่งตะวันออกของแม่น้ำเจ้าพระยา วันสถาปนากรุงเทพฯ อย่างเป็นทางการคือ 21 เมษายน 1782 (พ.ศ. 2325) ซึ่งเป็นวันประกอบพิธียกเสาหลักเมือง',
    sources: [{ label: 'Wikipedia — History of Bangkok', url: 'https://en.wikipedia.org/wiki/History_of_Bangkok' }],
  },
};

export const FICTION_NOTE = 'Dig sites and items in RELIC are fictional; these cards share real-world background.';
