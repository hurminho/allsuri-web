import type { InterviewAnswer, NextQuestion } from './ai-order'

/**
 * 웹 AI 견적 문답 대본.
 *
 * 질문은 AI 가 아니라 이 대본이 정합니다. 공종(대분류, lib/trade-categories.ts)마다 사업자가
 * 견적을 내는 데 실제로 필요한 것만 묻고, 고객이 첫 문장에서 이미 말한 것은 다시 묻지 않습니다.
 * 답변에서 세부 공종·긴급도·고객이 모르는 항목까지 코드로 정해, AI 가 틀려도 접수서가 흔들리지 않게 합니다.
 */

export const MAX_INTERVIEW_QUESTIONS = 5

type Option = {
  value: string
  label: string
  /** 고객 첫 문장이 이 옵션 하나에만 맞으면 질문을 건너뛰고 이 답으로 칩니다. */
  hint?: RegExp
  /** 이 답이면 세부 공종(orders.subcategory) */
  sub?: string
  /** 이 답이면 긴급도 */
  urgency?: 'high' | 'low'
  /** 고장이 아니라 계획된 교체·설치·청소 (원인 추정이 필요 없음) */
  plan?: boolean
  /** 기타로 시작했을 때 이 답이 고르는 공종 */
  group?: string
}

type Lookup = (id: string) => string | undefined

type ScriptQuestion = {
  id: string
  /** 접수서 '확인된 내용'에 쓰는 짧은 이름 */
  label: string
  question: string
  options: Option[]
  showIf?: (value: Lookup) => boolean
}

const UNKNOWN: Option = { value: 'unknown', label: '잘 모르겠어요' }

function q(id: string, label: string, question: string, options: Option[], showIf?: ScriptQuestion['showIf']): ScriptQuestion {
  return { id, label, question, options, showIf }
}

const WHEN = q('when', '시작', '언제부터 그랬나요?', [
  { value: 'today', label: '오늘부터' },
  { value: 'few_days', label: '2~3일 전부터' },
  { value: 'week_plus', label: '일주일 이상 됐어요' },
])

const USAGE = q('usage', '사용', '지금 사용은 어떤가요?', [
  { value: 'unusable', label: '지금은 쓰기 어려워요', urgency: 'high' },
  { value: 'inconvenient', label: '불편하지만 쓸 수는 있어요' },
  { value: 'not_urgent', label: '급하지는 않아요', urgency: 'low' },
])

const TIMING = q('timing', '희망 시기', '언제 작업하면 좋을까요?', [
  { value: 'asap', label: '최대한 빨리', urgency: 'high' },
  { value: 'this_week', label: '이번 주 안에' },
  { value: 'flexible', label: '날짜는 맞출 수 있어요', urgency: 'low' },
])

const BUILDING = q('building', '건물', '어떤 건물인가요?', [
  { value: 'apartment', label: '아파트', hint: /아파트/ },
  { value: 'villa', label: '빌라·주택', hint: /빌라|주택|다세대/ },
  { value: 'officetel', label: '오피스텔·원룸', hint: /오피스텔|원룸|투룸/ },
  { value: 'commercial', label: '상가·사무실', hint: /상가|사무실|매장/ },
])

function product(question: string, showIf?: ScriptQuestion['showIf']) {
  return q('product', '자재', question, [
    { value: 'have', label: '네, 준비했어요' },
    { value: 'contractor', label: '업체에서 준비해 주세요' },
    { value: 'consult', label: '상담하고 정할게요' },
  ], showIf)
}

const SCRIPTS: Record<string, ScriptQuestion[]> = {
  '하수구·막힘': [
    q('fixture', '막힌 곳', '어디가 막혔나요?', [
      { value: 'toilet', label: '변기', hint: /변기/, sub: '변기 막힘' },
      { value: 'sink', label: '싱크대', hint: /싱크/, sub: '싱크대 막힘' },
      { value: 'basin', label: '세면대·욕조', hint: /세면|욕조/, sub: '세면대·욕조 막힘' },
      { value: 'floor_drain', label: '욕실·베란다 바닥 배수구', hint: /배수구|하수구/, sub: '하수구·배수구 막힘' },
      { value: 'washer', label: '세탁기 배수', hint: /세탁기/, sub: '하수구·배수구 막힘' },
    ]),
    q('symptom', '증상', '지금 어떤 상태인가요?', [
      { value: 'blocked', label: '아예 안 내려가요', hint: /아예|전혀|꽉/ },
      { value: 'slow', label: '천천히 내려가요', hint: /천천히|느리/ },
      { value: 'backflow', label: '물이 거꾸로 올라와요', hint: /역류|올라와/ },
      { value: 'odor', label: '냄새가 나요', hint: /냄새|악취/ },
    ]),
    q('tried', '해 본 조치', '직접 해 보신 것이 있나요?', [
      { value: 'plunger', label: '뚫어뻥을 써 봤어요' },
      { value: 'chemical', label: '약품을 부어 봤어요' },
      { value: 'none', label: '아무것도 안 해 봤어요' },
    ]),
    USAGE,
  ],

  '누수·방수': [
    q('where', '위치', '물이 새거나 젖은 곳은 어디인가요?', [
      { value: 'ceiling', label: '천장', hint: /천장/, sub: '누수 탐지' },
      { value: 'wall', label: '벽', hint: /벽(?!지)/, sub: '누수 탐지' },
      { value: 'floor', label: '바닥', hint: /바닥/, sub: '누수 탐지' },
      { value: 'under_sink', label: '싱크대·세면대 아래', hint: /싱크|세면대/, sub: '누수 보수' },
      { value: 'veranda', label: '베란다·창틀', hint: /베란다|발코니|창틀|샷시|새시/, sub: '베란다·발코니 방수' },
      { value: 'bath', label: '욕실', hint: /욕실|화장실/, sub: '욕실 방수' },
      { value: 'roof', label: '옥상·외벽', hint: /옥상|외벽/, sub: '옥상·외벽 방수' },
    ]),
    q('how', '상태', '지금은 어떤 상태인가요?', [
      { value: 'drip', label: '물이 똑똑 떨어져요', hint: /떨어/ },
      { value: 'wet', label: '젖어 있거나 얼룩이 생겼어요', hint: /젖|얼룩/ },
      { value: 'puddle', label: '바닥에 물이 고여요', hint: /고여|고인/ },
      { value: 'rain', label: '비 올 때만 새요', hint: /비\s*(가|올|오)/ },
      { value: 'mold', label: '곰팡이가 생겼어요', hint: /곰팡이/ },
    ]),
    WHEN,
    q('stop_valve', '수도 잠금', '수도를 잠그면 물이 멈추나요?', [
      { value: 'stops', label: '멈추는 것 같아요' },
      { value: 'continues', label: '잠가도 계속 새요' },
      { value: 'not_tried', label: '아직 안 해 봤어요' },
    ], (v) => v('how') !== 'rain' && v('where') !== 'roof'),
    USAGE,
  ],

  '수도·급수': [
    q('fixture', '대상', '어떤 것을 손봐야 하나요?', [
      { value: 'faucet', label: '수전(수도꼭지)', hint: /수전|꼭지/, sub: '수전·샤워기 교체' },
      { value: 'shower', label: '샤워기', hint: /샤워기/, sub: '수전·샤워기 교체' },
      { value: 'basin_toilet', label: '세면대·양변기', hint: /세면대|변기/, sub: '세면대·양변기 설치·교체' },
      { value: 'pipe', label: '수도 배관·계량기', hint: /배관|계량기|동파/, sub: '수도 배관 수리·교체' },
      { value: 'pump', label: '급수펌프·물탱크', hint: /펌프|물탱크/, sub: '급수펌프·물탱크' },
      { value: 'purifier', label: '정수기·연수기', hint: /정수기|연수기/, sub: '정수기·연수기 설치' },
    ]),
    q('work', '작업', '어떤 작업이 필요하세요?', [
      { value: 'repair', label: '고장 나서 고쳐야 해요', hint: /고장|새요|안\s*나와|약해/ },
      { value: 'replace', label: '새 제품으로 바꾸고 싶어요', hint: /교체|교환|바꾸/, plan: true },
      { value: 'install', label: '새로 설치하고 싶어요', hint: /설치|달아/, plan: true },
    ]),
    q('symptom', '증상', '어떤 증상인가요?', [
      { value: 'leak', label: '물이 새요', hint: /새요|샌다|새는|누수/ },
      { value: 'weak', label: '물이 안 나오거나 약해요', hint: /안\s*나와|약해|수압/ },
      { value: 'handle', label: '손잡이·레버가 고장 났어요', hint: /손잡이|레버|헛돌/ },
      { value: 'frozen', label: '얼었어요(동파)', hint: /얼었|동파/ },
    ], (v) => v('work') !== 'replace' && v('work') !== 'install'),
    product('새 제품은 준비하셨나요?', (v) => v('work') === 'replace' || v('work') === 'install'),
    USAGE,
  ],

  '보일러·난방': [
    q('symptom', '증상', '어떤 문제가 있나요?', [
      { value: 'no_heat', label: '난방이 안 돼요', hint: /난방.{0,4}(안|않)/, sub: '보일러 수리' },
      { value: 'no_hot_water', label: '온수가 안 나와요', hint: /온수.{0,4}(안|않)/, sub: '보일러 수리' },
      { value: 'error', label: '에러 코드가 떠요', hint: /에러|코드|점멸/, sub: '보일러 수리' },
      { value: 'leak_noise', label: '물이 새거나 소리가 나요', hint: /새요|새는|소리|소음/, sub: '보일러 수리' },
      { value: 'replace', label: '고장은 아니고 교체하고 싶어요', hint: /교체|바꾸/, plan: true, sub: '보일러 교체' },
    ]),
    q('age', '사용 연수', '보일러는 몇 년쯤 쓰셨나요?', [
      { value: 'under5', label: '5년 미만' },
      { value: '5to10', label: '5~10년' },
      { value: 'over10', label: '10년 이상' },
    ]),
    { ...WHEN, showIf: (v) => v('symptom') !== 'replace' },
    { ...USAGE, showIf: (v) => v('symptom') !== 'replace' },
    { ...TIMING, showIf: (v) => v('symptom') === 'replace' },
  ],

  '에어컨·공조': [
    q('work', '작업', '어떤 작업이 필요하세요?', [
      { value: 'install', label: '새로 설치', hint: /신규|새로|설치/, plan: true, sub: '에어컨 설치·이전' },
      { value: 'move', label: '이전 설치(옮기기)', hint: /이전|옮/, plan: true, sub: '에어컨 설치·이전' },
      { value: 'repair', label: '고장 수리·가스 충전', hint: /고장|수리|가스|충전|안\s*시원|시원하지/, sub: '에어컨 수리·가스 충전' },
      { value: 'vent', label: '환기·덕트', hint: /환기|덕트|전열/, sub: '환기·전열교환기' },
    ]),
    q('type', '종류', '어떤 에어컨인가요?', [
      { value: 'wall', label: '벽걸이', hint: /벽걸이/ },
      { value: 'stand', label: '스탠드', hint: /스탠드/ },
      { value: 'system', label: '시스템(천장형)', hint: /시스템|천장형/, sub: '시스템 에어컨' },
      { value: 'window', label: '창문형·이동식', hint: /창문형|이동식/ },
    ], (v) => v('work') !== 'vent'),
    q('count', '대수', '몇 대인가요?', [
      { value: '1', label: '1대' },
      { value: '2', label: '2대' },
      { value: '3plus', label: '3대 이상' },
    ], (v) => v('work') !== 'vent'),
    q('symptom', '증상', '어떤 증상인가요?', [
      { value: 'not_cool', label: '바람이 시원하지 않아요', hint: /시원하지|안\s*시원|미지근/ },
      { value: 'not_working', label: '작동이 안 돼요', hint: /작동|안\s*켜|꺼져/ },
      { value: 'water', label: '물이 떨어져요', hint: /물이?\s*(떨어|새)/ },
      { value: 'noise_odor', label: '소음·냄새가 나요', hint: /소음|소리|냄새/ },
    ], (v) => v('work') === 'repair'),
    { ...USAGE, showIf: (v) => v('work') === 'repair' },
    { ...TIMING, showIf: (v) => v('work') !== 'repair' },
  ],

  전기: [
    q('fixture', '대상', '어떤 부분인가요?', [
      { value: 'light', label: '전구·조명', hint: /전구|조명|형광등|등기구|전등|LED|엘이디|센서등|다운라이트|매입등|방등|거실등/i, sub: '조명 교체·설치' },
      { value: 'outlet', label: '콘센트·스위치', hint: /콘센트|스위치/, sub: '콘센트·스위치' },
      { value: 'breaker', label: '차단기·누전', hint: /차단기|누전|두꺼비집|정전|전기가\s*(나|안)/, sub: '차단기·누전' },
      { value: 'wiring', label: '배선·전기 증설', hint: /배선|증설|전선|전기\s*용량/, sub: '배선·증설' },
      { value: 'door', label: '인터폰·도어락', hint: /인터폰|도어락|비디오폰|현관\s*키/, sub: '인터폰·도어락' },
    ]),
    q('symptom', '상황', '어떤 상황인가요?', [
      { value: 'not_working', label: '고장 났어요(안 켜지거나 깜빡여요)', hint: /고장|안\s*켜|안\s*들어|깜빡|나갔|안\s*돼/ },
      { value: 'tripping', label: '차단기가 자꾸 내려가요', hint: /내려가|떨어져|트립/, urgency: 'high' },
      { value: 'burning', label: '타는 냄새가 나거나 불꽃이 튀어요', hint: /타는|스파크|불꽃|연기|그을/, urgency: 'high' },
      { value: 'replace', label: '고장은 아니고 교체·새로 설치하고 싶어요', hint: /교체|교환|설치|바꾸|달아/, plan: true },
    ]),
    q('light_type', '조명 종류', '어떤 조명인가요?', [
      { value: 'bulb', label: '돌려 끼우는 전구' },
      { value: 'fluorescent', label: '형광등', hint: /형광등/ },
      { value: 'led_panel', label: 'LED 방등·거실등(넓적한 등)', hint: /LED|엘이디|방등|거실등|평판/i },
      { value: 'downlight', label: '천장에 박힌 매입등', hint: /매입등|다운라이트/ },
      { value: 'sensor', label: '현관 센서등', hint: /센서/ },
    ], (v) => v('fixture') === 'light'),
    q('count', '개수', '몇 개인가요?', [
      { value: '1', label: '1개' },
      { value: '2to3', label: '2~3개' },
      { value: '4plus', label: '4개 이상' },
    ], (v) => v('fixture') === 'light' || v('fixture') === 'outlet'),
    product('교체할 전구·조명이나 부품은 준비하셨나요?', (v) => v('fixture') === 'light' || v('symptom') === 'replace'),
    { ...USAGE, showIf: (v) => v('symptom') !== 'replace' && v('symptom') !== 'burning' },
  ],

  '주방·욕실 설비': [
    q('fixture', '대상', '어떤 공사인가요?', [
      { value: 'sink', label: '싱크대', hint: /싱크/, sub: '싱크대 교체' },
      { value: 'hood', label: '주방 후드', hint: /후드/, sub: '주방 후드' },
      { value: 'bath', label: '욕실 공사', hint: /욕실|화장실/, sub: '욕실 부분 공사' },
      { value: 'tile', label: '타일·줄눈', hint: /타일|줄눈/, sub: '타일·줄눈 보수' },
      { value: 'tub', label: '욕조·샤워부스', hint: /욕조|샤워부스/, sub: '욕실 부분 공사' },
    ]),
    q('work', '작업', '어떤 작업이 필요하세요?', [
      { value: 'repair', label: '고장·파손된 부분 수리', hint: /고장|수리|깨|파손|떨어/ },
      { value: 'replace', label: '전체 교체', hint: /교체|바꾸/, plan: true },
      { value: 'install', label: '새로 설치·시공', hint: /설치|시공/, plan: true },
    ]),
    q('scope', '범위', '범위는 어느 정도인가요?', [
      { value: 'small', label: '일부분(1~2곳)' },
      { value: 'one_side', label: '벽이나 바닥 한 면' },
      { value: 'whole', label: '욕실 전체' },
    ], (v) => v('fixture') === 'bath' || v('fixture') === 'tile'),
    product('새 제품은 준비하셨나요?', (v) => v('work') === 'replace' || v('work') === 'install'),
    TIMING,
  ],

  '입주·이사 청소': [
    q('service', '청소 종류', '어떤 청소인가요?', [
      { value: 'move_in', label: '입주 청소(빈집)', hint: /입주/, plan: true, sub: '입주 청소' },
      { value: 'move_out', label: '이사 나가는 집 청소', hint: /이사/, plan: true, sub: '이사 청소' },
      { value: 'living', label: '살고 있는 집 청소', hint: /거주|살고/, plan: true, sub: '거주 중 청소' },
      { value: 'construction', label: '공사·준공 후 청소', hint: /준공|공사/, plan: true, sub: '준공·공사 후 청소' },
    ]),
    BUILDING,
    q('size', '평수', '평수(공급면적)는 어떻게 되나요?', [
      { value: 'under20', label: '20평 미만' },
      { value: '20s30s', label: '20~30평대' },
      { value: '40s', label: '40평대' },
      { value: '50plus', label: '50평 이상' },
    ]),
    q('extra', '추가 요청', '특별히 신경 써야 할 것이 있나요?', [
      { value: 'heavy', label: '곰팡이·스티커·공사 먼지 등 오염이 심해요' },
      { value: 'veranda', label: '베란다·창틀·새시까지 꼼꼼히' },
      { value: 'deodorize', label: '새집증후군·냄새 제거도 원해요' },
      { value: 'basic', label: '기본 청소면 돼요' },
    ]),
  ],

  '상가·건물 청소': [
    q('service', '청소 종류', '어떤 청소인가요?', [
      { value: 'office', label: '사무실·상가 청소', hint: /사무실|상가|매장/, plan: true, sub: '사무실·상가 청소' },
      { value: 'stairs', label: '계단·건물 정기 청소', hint: /계단|건물/, plan: true, sub: '계단·건물 정기 청소' },
      { value: 'window', label: '유리창·외벽 청소', hint: /유리창|외벽/, plan: true, sub: '유리창·외벽 청소' },
      { value: 'wax', label: '바닥 왁스·광택', hint: /왁스|광택/, plan: true, sub: '바닥 왁스·광택' },
    ]),
    q('frequency', '횟수', '한 번만인가요, 정기적으로인가요?', [
      { value: 'once', label: '한 번만', hint: /한\s*번|1회/ },
      { value: 'weekly', label: '주 1회 이상 정기', hint: /매주|주\s*\d회/ },
      { value: 'monthly', label: '월 1~2회 정기', hint: /매달|월\s*\d회/ },
    ]),
    q('size', '면적', '면적은 어느 정도인가요?', [
      { value: 'under20', label: '20평 미만' },
      { value: '20to50', label: '20~50평' },
      { value: '50to100', label: '50~100평' },
      { value: 'over100', label: '100평 이상' },
    ]),
  ],

  '가전·설비 청소': [
    q('item', '대상', '무엇을 청소하나요?', [
      { value: 'ac_wall', label: '벽걸이 에어컨', hint: /벽걸이/, plan: true, sub: '에어컨 분해 세척' },
      { value: 'ac_stand', label: '스탠드 에어컨', hint: /스탠드/, plan: true, sub: '에어컨 분해 세척' },
      { value: 'ac_system', label: '시스템(천장형) 에어컨', hint: /시스템|천장형/, plan: true, sub: '에어컨 분해 세척' },
      { value: 'washer_top', label: '일반(통돌이) 세탁기', hint: /통돌이|일반\s*세탁기/, plan: true, sub: '세탁기 분해 세척' },
      { value: 'washer_drum', label: '드럼 세탁기', hint: /드럼/, plan: true, sub: '세탁기 분해 세척' },
      { value: 'hood', label: '주방 후드', hint: /후드/, plan: true, sub: '주방 후드 청소' },
      { value: 'boiler_pipe', label: '보일러·난방 배관', hint: /보일러|난방|배관/, plan: true, sub: '보일러·난방 배관 청소' },
    ]),
    q('count', '대수', '몇 대인가요?', [
      { value: '1', label: '1대' },
      { value: '2', label: '2대' },
      { value: '3plus', label: '3대 이상' },
    ]),
    q('last', '마지막 청소', '마지막으로 청소한 때는 언제인가요?', [
      { value: 'within1y', label: '1년 이내' },
      { value: '1to3y', label: '1~3년 전' },
      { value: 'never', label: '3년 이상 됐거나 한 번도 안 했어요' },
    ]),
  ],

  '위생·특수 청소': [
    q('service', '작업', '어떤 작업인가요?', [
      { value: 'mold', label: '욕실 곰팡이 제거', hint: /곰팡이/, plan: true, sub: '욕실 곰팡이 제거' },
      { value: 'grout', label: '줄눈 시공', hint: /줄눈/, plan: true, sub: '줄눈 시공' },
      { value: 'pest', label: '소독·방역·해충', hint: /소독|방역|해충|벌레|바퀴|개미|진드기/, plan: true, sub: '소독·방역·해충' },
      { value: 'tank', label: '저수조·정화조 청소', hint: /저수조|정화조/, plan: true, sub: '저수조·정화조 청소' },
      { value: 'fabric', label: '매트리스·소파 클리닝', hint: /매트리스|소파|침대/, plan: true, sub: '매트리스·소파 클리닝' },
      { value: 'special', label: '특수 청소(쓰레기 집 등)', hint: /특수|쓰레기|고독사|저장강박/, plan: true, sub: '특수 청소' },
    ]),
    q('scope', '범위', '범위는 어느 정도인가요?', [
      { value: 'one', label: '욕실·방 1곳' },
      { value: 'several', label: '2~3곳' },
      { value: 'whole', label: '집 전체' },
      { value: 'building', label: '상가·건물' },
    ]),
    q('severity', '정도', '상태는 어느 정도인가요?', [
      { value: 'light', label: '가벼운 편이에요' },
      { value: 'heavy', label: '심한 편이에요' },
    ]),
  ],
}

/** 공종을 알 수 없을 때(기타) 쓰는 질문 */
const GENERIC: ScriptQuestion[] = [
  q('where', '위치', '어느 공간인가요?', [
    { value: 'bath', label: '화장실', hint: /화장실|욕실/ },
    { value: 'kitchen', label: '주방', hint: /주방|부엌/ },
    { value: 'room', label: '방·거실', hint: /방|거실/ },
    { value: 'outdoor', label: '베란다·옥상·외부', hint: /베란다|옥상|외부|마당/ },
    { value: 'common', label: '건물 공용부(계단·주차장 등)', hint: /계단|주차장|공용/ },
  ]),
  q('work', '작업', '어떤 작업이 필요하세요?', [
    { value: 'repair', label: '고장·파손 수리', hint: /고장|수리|깨|파손/ },
    { value: 'replace', label: '교체·설치', hint: /교체|설치|바꾸/, plan: true },
    { value: 'check', label: '점검·상담', hint: /점검|상담|확인/ },
  ]),
  USAGE,
]

/** 첫 문장으로 공종을 정하지 못하면 이 질문으로 고르게 합니다. */
const KIND = q('kind', '분야', '어떤 일이 필요하신가요?', [
  { value: 'clog', label: '막혔어요(변기·싱크대·배수구)', group: '하수구·막힘' },
  { value: 'leak', label: '물이 새요(누수·방수)', group: '누수·방수' },
  { value: 'water', label: '수도·수전·세면대·양변기', group: '수도·급수' },
  { value: 'boiler', label: '보일러·난방·온수', group: '보일러·난방' },
  { value: 'aircon', label: '에어컨 설치·수리·환기', group: '에어컨·공조' },
  { value: 'electric', label: '전기·조명·콘센트·도어락', group: '전기' },
  { value: 'kitchen_bath', label: '싱크대·후드·욕실·타일 공사', group: '주방·욕실 설비' },
  { value: 'home_clean', label: '입주·이사·거주 청소', group: '입주·이사 청소' },
  { value: 'appliance_clean', label: '에어컨·세탁기 분해 세척', group: '가전·설비 청소' },
  { value: 'other', label: '그 외', group: '기타' },
])

/** 첫 문장 → 공종(대분류). 앞 규칙이 우선합니다. */
const RULES: [string, RegExp][] = [
  ['가전·설비 청소', /(에어컨|세탁기|후드|건조기|보일러|난방\s*배관).{0,8}(청소|세척|클리닝)|분해\s*세척/],
  ['위생·특수 청소', /곰팡이\s*(제거|청소)|줄눈|소독|방역|해충|벌레|정화조|저수조|매트리스|소파\s*(청소|클리닝)|특수\s*청소|쓰레기\s*집|고독사/],
  ['상가·건물 청소', /(사무실|상가|매장|건물|계단|빌딩).{0,6}청소|유리창|외벽\s*청소|왁스|광택/],
  ['입주·이사 청소', /입주|청소/],
  ['하수구·막힘', /막혀|막힘|막혔|막힌|안\s*내려가|역류|하수구|배수구|고압\s*세척|내시경|뚫어/],
  ['보일러·난방', /보일러|난방|온수|분배기/],
  ['에어컨·공조', /에어컨|실외기|냉방|환기|전열\s*교환|덕트/],
  ['누수·방수', /누수|물\s*이?\s*(새|샌|떨어)|새요|샌다|새는|젖어|젖었|물\s*자국|방수|옥상|외벽|비\s*(가|올|오).{0,6}(새|들어)|실리콘|코킹|곰팡이/],
  ['전기', /전구|조명|형광등|등기구|전등|LED|엘이디|콘센트|스위치|차단기|누전|두꺼비집|전기|배선|정전|인터폰|도어락|센서등|불이\s*안/i],
  ['수도·급수', /수전|수도|꼭지|샤워기|세면대|양변기|급수|동파|계량기|수압|물탱크|정수기|연수기/],
  ['주방·욕실 설비', /싱크대|후드|욕실|화장실|타일|욕조|샤워부스|변기/],
]

export function inferCategory(text: string): string {
  for (const [group, re] of RULES) if (re.test(text)) return group
  return '기타'
}

function optionOf(qn: ScriptQuestion, answer: string): Option | undefined {
  return qn.options.find((o) => o.label === answer || o.value === answer)
}

/** 첫 문장이 옵션 하나에만 맞으면 그 옵션 */
function impliedOption(qn: ScriptQuestion, text: string): Option | undefined {
  const hits = qn.options.filter((o) => o.hint?.test(text))
  return hits.length === 1 ? hits[0] : undefined
}

type Step = { question: ScriptQuestion; option?: Option; answer: string }

/** 대본을 따라가며 지금까지의 답(직접 답·첫 문장에서 알 수 있는 답)과 다음 질문을 계산합니다. */
function walk(initialText: string, answers: InterviewAnswer[]) {
  const byId = new Map(answers.map((a) => [a.questionId, String(a.answer ?? '')]))
  const inferred = inferCategory(initialText)

  let category = inferred
  let script: ScriptQuestion[]
  if (inferred === '기타') {
    const kindAnswer = byId.get('kind')
    const picked = kindAnswer !== undefined ? (optionOf(KIND, kindAnswer)?.group ?? '기타') : null
    category = picked ?? '기타'
    script = [KIND, ...(picked === null ? [] : (SCRIPTS[picked] ?? GENERIC))]
  } else {
    script = SCRIPTS[inferred] ?? GENERIC
  }

  const steps: Step[] = []
  const values = new Map<string, string>()
  const lookup: Lookup = (id) => values.get(id)
  let next: ScriptQuestion | null = null

  for (const qn of script) {
    if (qn.showIf && !qn.showIf(lookup)) continue
    const answer = byId.get(qn.id)
    if (answer !== undefined) {
      const option = optionOf(qn, answer)
      if (option) values.set(qn.id, option.value)
      steps.push({ question: qn, option, answer })
      continue
    }
    const implied = impliedOption(qn, initialText)
    if (implied) {
      values.set(qn.id, implied.value)
      steps.push({ question: qn, option: implied, answer: implied.label })
      continue
    }
    if (!next) next = qn
  }

  if (answers.length >= MAX_INTERVIEW_QUESTIONS) next = null
  return { category, steps, next }
}

function toNextQuestion(qn: ScriptQuestion): NextQuestion {
  return {
    id: qn.id,
    question: qn.question,
    type: 'single_choice',
    options: [...qn.options, UNKNOWN].map((o) => ({ value: o.value, label: o.label })),
  }
}

export function nextScriptQuestion(initialText: string, answers: InterviewAnswer[]): NextQuestion | null {
  const { next } = walk(initialText, answers)
  return next ? toNextQuestion(next) : null
}

export function shouldFinalizeInterview(initialText: string, answers: InterviewAnswer[]): boolean {
  return walk(initialText, answers).next === null
}

/** 첫 문장 + 답변에서 정한 공종(대분류) */
export function resolveCategory(initialText: string, answers: InterviewAnswer[]): string {
  return walk(initialText, answers).category
}

export type InterviewFacts = {
  category: string
  subcategory: string | null
  urgency: 'low' | 'normal' | 'high'
  /** 고장이 아니라 계획된 교체·설치·청소라 원인 추정이 필요 없음 */
  planned: boolean
  facts: { label: string; value: string }[]
  unknownItems: string[]
  workLocation: string
}

/** 문답 결과를 접수서용 사실로 정리합니다(AI 를 쓰지 않음). */
export function interviewFacts(initialText: string, answers: InterviewAnswer[]): InterviewFacts {
  const { category, steps } = walk(initialText, answers)
  const facts: InterviewFacts['facts'] = []
  const unknownItems: string[] = []
  let subcategory: string | null = null
  let high = false
  let low = false
  let planned = false
  let workLocation = ''

  for (const s of steps) {
    if (s.question.id === 'kind') continue
    const answer = s.answer.trim()
    if (!answer) continue
    if (!s.option && /모르/.test(answer)) {
      unknownItems.push(s.question.label)
      continue
    }
    facts.push({ label: s.question.label, value: answer })
    if (s.option?.sub && !subcategory) subcategory = s.option.sub
    if (s.option?.urgency === 'high') high = true
    if (s.option?.urgency === 'low') low = true
    if (s.option?.plan) planned = true
    if (!workLocation && s.question.id === 'where') workLocation = answer
  }

  return {
    category,
    subcategory,
    urgency: high ? 'high' : low ? 'low' : 'normal',
    planned,
    facts,
    unknownItems,
    workLocation,
  }
}
