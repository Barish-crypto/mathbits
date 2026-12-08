/**
 * M30.1 — narration text → visual concepts.
 * Deterministic VI/EN lexicon with sense rules (e.g. "chia lương" = salary budgeting,
 * "hạt chia" = chia seeds). Longest multi-word match first, with and without diacritics.
 * No ML model; unmatched text falls back to topic concepts then a symbolic shot by purpose.
 */
import type { ConceptsForText, NarrativePurpose, VisualConcept } from "./types.js";

/** Strip Vietnamese diacritics, đ→d, lowercase. */
export function foldVietnamese(text: string): string {
  return String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d");
}

/** Stock noise that is wrong for every everyday-life concept. */
const NOISE = ["robot", "humanoid", "mannequin", "3d render", "3d illustration", "cgi"];
/** Abstract architecture — wrong unless the concept is a place. */
const ARCH = ["skyscraper", "glass building", "architecture", "building facade"];
/** Faces / lifestyle — wrong for MathBits algorithm explainers. */
const FACE = [
  "person",
  "face",
  "portrait",
  "selfie",
  "woman",
  "man",
  "girl",
  "boy",
  "anime",
  "human face",
  "facepalm",
  "model",
  "influencer",
];
const ALGO_NEG = [
  ...FACE,
  "coffee",
  "cafe",
  "flat lay desk aesthetic",
  "checklist graphic",
  "fountain pen",
  "mountain sunrise",
  "lifestyle stock",
];

export const ALGO_NICHES = new Set([
  "sorting",
  "searching",
  "complexity",
  "data-structures",
  "graphs-ml",
]);

interface LexEntry {
  key: string;
  terms: string[];
  subject: string;
  action?: string;
  environment?: string;
  queries: string[];
  neg?: string[];
  /** true = place concept, buildings are not noise. */
  place?: boolean;
  literal?: boolean;
  conf?: number;
  /** Folded words; at least one must occur near the match (sense rule). */
  context?: string[];
  /** Algorithm / CS explainer concepts (MathBits). */
  domain?: "algorithm";
}

type Opts = Omit<LexEntry, "key" | "terms" | "subject" | "queries">;

function uniq(list: string[]): string[] {
  return [...new Set(list.filter(Boolean))];
}

function L(key: string, terms: string[], subject: string, queries: string[], opts: Opts = {}): LexEntry {
  return { key, terms, subject, queries, ...opts };
}

/** Algorithm lexicon helper — always bans faces/lifestyle in negatives. */
function A(key: string, terms: string[], subject: string, queries: string[], opts: Opts = {}): LexEntry {
  return L(key, terms, subject, queries, {
    ...opts,
    domain: "algorithm",
    neg: uniq([...(opts.neg ?? []), ...ALGO_NEG]),
    environment: opts.environment ?? "algorithm diagram board",
  });
}

const FOOD_WRONG = ["chia seed", "chia", "pudding", "berry", "bowl", "smoothie", "breakfast", "granola", "yogurt"];

const LEXICON: LexEntry[] = [
  // ── Algorithms / CS (MathBits) — multi-word first ──
  A("bubble_sort", ["bubble sort", "bubblesort", "sắp xếp nổi bọt", "sap xep noi bot"],
    "bubble sort array bars swapping",
    ["bubble sort algorithm bars swapping adjacent elements diagram", "vertical array bars bubble sort animation still teal accent", "sorting algorithm chalkboard adjacent swap arrows no people"],
    { action: "swapping adjacent bars" }),
  A("quick_sort", ["quick sort", "quicksort", "chia để trị", "chia de tri", "divide and conquer sort"],
    "quick sort partition pivot diagram",
    ["quick sort partition pivot array diagram teal", "divide and conquer sorting bars chalkboard", "algorithm pivot split array visualization no people"],
    { action: "partitioning around pivot" }),
  A("merge_sort", ["merge sort", "mergesort", "sắp xếp trộn", "sap xep tron"],
    "merge sort divide merge diagram",
    ["merge sort divide and merge array diagram", "two sorted halves merging into one bars", "algorithm merge step chalkboard teal"],
    { action: "merging sorted halves" }),
  A("binary_search", ["binary search", "tìm kiếm nhị phân", "tim kiem nhi phan"],
    "binary search mid pointer on sorted array",
    ["binary search mid low high pointers on sorted array diagram", "halving search space algorithm chalkboard", "sorted array binary search teal accent no people"],
    { action: "halving search range" }),
  A("linear_search", ["linear search", "tìm kiếm tuyến tính", "tim kiem tuyen tinh", "sequential search"],
    "linear search scanning array left to right",
    ["linear search scanning each array element diagram", "sequential search pointer walking array bars", "algorithm linear scan chalkboard no people"],
    { action: "scanning sequentially" }),
  A("sorting_algo", ["sorting", "sắp xếp", "sap xep", "thuật toán sắp xếp", "sort algorithm"],
    "sorting algorithm array bars",
    ["sorting algorithm colored array bars diagram", "unordered bars becoming sorted visualization", "algorithm sorting board teal accent no people"],
    { action: "sorting bars" }),
  A("big_o", ["big o", "big-o", "độ phức tạp", "do phuc tap", "time complexity", "o(n)", "o(1)", "o(n²)", "o(n^2)", "o(n log n)", "o(n2)"],
    "big O complexity growth curves",
    ["big O notation complexity curves o(n) vs o(n2) diagram", "algorithm complexity chart chalkboard teal", "time complexity growth curves educational board no people"],
    { action: "comparing growth curves" }),
  A("stack_ds", ["stack vs queue", "stack", "ngăn xếp", "ngan xep", "lifo"],
    "stack data structure push pop diagram",
    ["stack data structure push pop vertical diagram", "LIFO stack blocks algorithm board", "stack visualization teal accent no people"],
    { action: "push pop on stack" }),
  A("queue_ds", ["queue", "hàng đợi", "hang doi", "fifo"],
    "queue data structure enqueue dequeue diagram",
    ["queue data structure FIFO diagram left to right", "enqueue dequeue blocks algorithm board", "queue visualization teal no people"],
    { action: "enqueue dequeue" }),
  A("hash_map", ["hash map", "hashmap", "hash table", "bảng băm", "bang bam"],
    "hash map key value buckets diagram",
    ["hash map key to bucket diagram teal", "hash table slots algorithm chalkboard", "key value hash function visualization no people"],
    { action: "mapping key to bucket" }),
  A("linked_list", ["linked list", "danh sách liên kết", "danh sach lien ket"],
    "linked list nodes with pointers",
    ["linked list nodes connected by arrows diagram", "singly linked list algorithm board", "node pointer chain visualization teal no people"],
    { action: "following next pointers" }),
  A("array_ds", ["mảng đã sort", "mang da sort", "mảng", "mang", "array vs", "array"],
    "array indexed cells diagram",
    ["array data structure indexed cells diagram", "vertical array boxes with indices teal", "algorithm array board no people"],
    { action: "indexing cells" }),
  A("bfs_dfs", ["bfs vs dfs", "bfs", "dfs", "breadth first", "depth first", "duyệt đồ thị", "duyet do thi"],
    "graph BFS DFS traversal diagram",
    ["graph tree BFS DFS traversal arrows diagram", "algorithm graph search board teal", "nodes edges traversal visualization no people"],
    { action: "traversing graph nodes" }),
  A("gradient_descent", ["gradient descent", "gradient", "hạ gradient", "ha gradient"],
    "gradient descent loss curve downhill",
    ["gradient descent ball rolling down loss curve diagram", "ML optimization slope chalkboard teal", "loss function minimum visualization no people"],
    { action: "descending loss curve" }),
  A("recursion_algo", ["recursion", "đệ quy", "de quy", "recursive"],
    "recursion call stack tree diagram",
    ["recursion call stack tree diagram teal", "recursive function calling itself chalkboard", "algorithm recursion visualization no people"],
    { action: "unwinding call stack" }),
  A("algorithm_generic", ["thuật toán", "thuat toan", "algorithm", "algorithms", "cs tip", "phỏng vấn thuật toán"],
    "algorithm steps on diagram board",
    ["algorithm steps diagram on teal chalkboard", "computer science algorithm board no people", "abstract data structure visualization vertical 9:16"],
    { action: "showing algorithm steps", literal: false, conf: 0.55 }),

  // ── Spending / pocket money ──
  L("takeaway_coffee", ["cafe mang đi", "cà phê mang đi", "cafe take away", "coffee mang đi", "takeaway coffee", "coffee to go", "take away coffee"],
    "takeaway coffee cup", ["hand holding takeaway coffee cup street", "paper coffee cup to go morning commute", "barista handing takeaway coffee cup"],
    { action: "hand holding cup", environment: "city street", neg: ["coffee bean", "coffee plantation"] }),
  L("coffee_cup", ["ly cafe", "ly cà phê", "cốc cà phê", "tách cà phê", "cafe", "cà phê", "coffee", "caphe"],
    "cup of coffee", ["person holding cup of coffee cafe table", "latte cup on wooden table morning"],
    { action: "sipping coffee", environment: "cafe table", neg: ["coffee plantation"] }),
  L("home_brew_coffee", ["tự pha", "pha cà phê", "pha cafe", "home brew", "cà phê phin", "phin"],
    "home brewed coffee", ["hands pouring drip coffee home kitchen", "vietnamese phin coffee filter dripping"],
    { action: "pouring coffee", environment: "home kitchen" }),
  L("milk_tea", ["trà sữa", "bubble tea", "milk tea"], "bubble milk tea cup",
    ["hand holding bubble milk tea cup", "milk tea cup with straw on table"], { action: "holding drink" }),
  L("salary_budget", ["chia lương", "chia tiền", "chia ngân sách", "chia thu nhập", "ngân sách", "budget", "budgeting", "quản lý tiền", "quản lý chi tiêu", "chi tiêu", "spending"],
    "salary budget cash envelopes", ["woman counting cash into budget envelopes", "hands sorting banknotes into envelopes", "budget planner with cash and calculator"],
    { action: "counting cash into envelopes", neg: FOOD_WRONG }),
  // Sense rule: bare "chia" (split) means budgeting only next to money words.
  L("salary_budget", ["chia"], "salary budget cash envelopes",
    ["woman counting cash into budget envelopes", "hands sorting banknotes into envelopes", "budget planner with cash and calculator"],
    { action: "counting cash into envelopes", neg: FOOD_WRONG, conf: 0.8, context: ["luong", "tien", "ngan sach", "thu nhap", "chi tieu", "budget", "salary", "income", "phan tram"] }),
  L("chia_seeds", ["hạt chia", "chia seed", "chia seeds", "chia pudding"], "chia seeds",
    ["chia seed pudding in glass jar", "spoon of chia seeds close up"], { action: "spooning chia seeds", environment: "kitchen counter" }),
  L("salary", ["lương", "tiền lương", "nhận lương", "ngày lương", "payday", "salary", "paycheck", "thu nhập", "income"],
    "salary paycheck", ["person checking salary deposit on phone banking app", "payday cash and payslip on desk"],
    { action: "receiving salary", neg: FOOD_WRONG }),
  L("raise_promotion", ["tăng lương", "thăng chức", "raise", "promotion"], "salary raise promotion",
    ["happy employee shaking hands with manager", "person celebrating at office desk"], { environment: "office" }),
  L("wallet", ["ví", "cái ví", "ví tiền", "cứu ví", "wallet"], "wallet", ["hand opening wallet with few banknotes", "empty leather wallet in hands"],
    { action: "opening wallet" }),
  L("cash", ["tiền mặt", "tiền giấy", "tiền", "cash", "banknote", "banknotes", "money"], "cash money banknotes",
    ["hands counting cash banknotes", "vietnamese dong banknotes on table"], { action: "counting cash" }),
  L("receipt", ["hóa đơn", "hoá đơn", "biên lai", "bill", "receipt", "receipts"], "receipt bill",
    ["person reading long shopping receipt", "hand holding paper receipt at counter"], { action: "reading receipt" }),
  L("online_shopping", ["mua sắm online", "mua online", "mua hàng online", "đặt hàng online", "online shopping", "shopping online", "shopee", "lazada", "tiki"],
    "online shopping on phone", ["hand scrolling online shopping app on phone", "person shopping online with phone and credit card"],
    { action: "scrolling shopping app" }),
  L("shopping_cart", ["giỏ hàng", "thêm vào giỏ", "add to cart", "cart"], "online shopping cart",
    ["finger tapping add to cart on phone screen", "shopping cart icon on smartphone"], { action: "tapping add to cart" }),
  L("sale_discount", ["giảm giá", "mã giảm giá", "khuyến mãi", "flash sale", "sale", "voucher", "deal"], "sale discount tag",
    ["sale discount tags in clothing store", "phone screen showing flash sale countdown"]),
  L("saving_money", ["tiết kiệm", "tiết kiệm tiền", "để dành", "heo đất", "ống heo", "save money", "saving money", "savings"],
    "saving money piggy bank", ["hand putting coin into piggy bank", "jar of coins savings on table"], { action: "dropping coin" }),
  L("notes", ["ghi chú", "ghi vào notes", "notes", "note", "ghi lại", "viết ra", "ghi"], "notes on phone",
    ["hand typing note on smartphone notes app", "person writing in small notepad"], { action: "typing a note" }),
  L("phone", ["điện thoại", "smartphone", "iphone", "phone"], "smartphone in hand",
    ["hand holding smartphone close up", "person looking at phone screen"], { action: "holding phone" }),
  L("banking_app", ["app ngân hàng", "ngân hàng", "banking app", "chuyển khoản", "internet banking", "số dư", "tài khoản", "bank"],
    "mobile banking app", ["hand holding phone with banking app", "person checking bank balance on smartphone"], { action: "checking balance on phone" }),
  L("impulse_buy", ["cần gấp", "mua đồ", "mua sắm", "chốt đơn", "impulse buy", "shopping", "mua"], "shopping bags impulse buy",
    ["person carrying many shopping bags", "woman hesitating before checkout"], { action: "carrying shopping bags" }),
  L("wait_24h", ["24 giờ", "24h", "24 tiếng", "rule 24", "một ngày"], "waiting 24 hours clock",
    ["alarm clock next to phone on bedside table", "hourglass timer on desk"], { action: "waiting" }),
  L("checkout", ["bấm mua", "thanh toán", "checkout", "thẻ tín dụng", "credit card", "quẹt thẻ"], "checkout payment",
    ["finger hovering over buy button on phone", "hand paying with credit card terminal"], { action: "tapping pay button" }),
  L("monthly_total", ["cộng cả tháng", "cả tháng", "mỗi tháng", "hàng tháng", "hằng tháng", "monthly", "máy tính bỏ túi", "calculator", "tính toán"],
    "calculator monthly expenses", ["hand using calculator with receipts", "monthly expense sheet and calculator on desk"], { action: "adding up expenses" }),
  L("price_tag", ["đắt", "đắt hơn", "đắt đỏ", "giá", "giá tiền", "expensive", "price"], "price tag",
    ["shocked person looking at price tag", "close up price tag in shop"], { action: "checking price" }),
  L("cheap", ["rẻ", "giá rẻ", "cheap"], "cheap price small coins", ["few coins in open palm", "cheap price label on product"]),
  L("debt", ["nợ", "vay", "vay tiền", "debt", "loan"], "debt bills", ["worried person with stack of bills", "hand holding unpaid bills"],
    { action: "worrying over bills" }),
  L("investing", ["đầu tư", "chứng khoán", "cổ phiếu", "invest", "investing"], "investing app chart",
    ["phone showing stock chart in hand", "person checking investment app"]),
  L("groceries", ["đi chợ", "siêu thị", "grocery", "groceries", "chợ"], "grocery shopping",
    ["person choosing vegetables at market", "hand holding grocery basket supermarket"], { action: "choosing groceries" }),
  L("food_delivery", ["đặt đồ ăn", "giao đồ ăn", "grab food", "food delivery", "shipper"], "food delivery",
    ["delivery rider handing food bag at door", "phone food delivery app order"]),

  // ── Everyday tips ──
  L("charger", ["sạc", "cục sạc", "dây sạc", "sạc dự phòng", "charger", "charging", "power bank"], "phone charger cable",
    ["hand plugging charger cable into phone", "phone charging on desk with cable"], { action: "plugging in charger" }),
  L("low_battery", ["hết pin", "pin yếu", "sắp hết pin", "low battery"], "phone low battery",
    ["phone screen low battery warning in hand", "worried person looking at dead phone"]),
  L("forgetting", ["quên", "hay quên", "quên mang", "forget", "forgot", "forgetful"], "forgetful person",
    ["person searching bag for forgotten item", "confused person checking pockets at door"], { action: "searching pockets" }),
  L("keys", ["chìa khóa", "chìa khoá", "keys"], "house keys", ["hand grabbing keys from hook by door", "keys on wooden table near door"],
    { action: "grabbing keys", neg: ["piano", "keyboard", "musical instrument", "musician", "computer keyboard", "typewriter"] }),
  L("morning", ["buổi sáng", "mỗi sáng", "sáng sớm", "sáng hôm sau", "thói quen sáng", "morning"], "morning routine",
    ["person stretching by window morning sunlight", "opening curtains bright morning bedroom"], { action: "stretching", environment: "bedroom sunlight" }),
  L("alarm", ["báo thức", "đồng hồ báo thức", "dậy sớm", "thức dậy", "alarm", "snooze"], "alarm clock",
    ["hand turning off alarm clock in bed", "phone alarm ringing on bedside table morning"], { action: "turning off alarm", environment: "bedside table" }),
  L("sleep", ["ngủ", "đi ngủ", "giấc ngủ", "ngủ đủ", "ngủ thiếu", "sleep", "sleep debt", "sleeping"], "person sleeping in bed",
    ["person sleeping peacefully in bed", "cozy bedroom bed at night"], { action: "sleeping", environment: "bedroom" }),
  L("late_night", ["thức khuya", "mất ngủ", "nửa đêm", "scroll đêm", "lướt đêm", "insomnia"], "awake late at night with phone",
    ["person in bed lit by phone screen at night", "insomnia person awake in dark bedroom"], { action: "scrolling phone in bed", environment: "dark bedroom" }),
  L("video_call", ["họp zoom", "họp online", "họp trực tuyến", "gọi video", "google meet", "video call", "zoom"], "video call meeting on laptop",
    ["person on video call laptop home desk", "laptop screen grid of video call participants"], { action: "talking on video call", environment: "home desk" }),
  L("meeting", ["cuộc họp", "phòng họp", "họp", "meeting"], "team meeting",
    ["small team meeting around table office", "colleagues talking in meeting room"], { environment: "meeting room" }),
  L("laptop", ["máy tính", "máy tính xách tay", "laptop", "computer", "macbook"], "laptop on desk",
    ["hands typing on laptop keyboard", "laptop on wooden desk with coffee"], { action: "typing on laptop" }),
  L("email", ["hộp thư", "inbox zero", "inbox", "email", "mail"], "email inbox on laptop",
    ["laptop screen with email inbox", "person clearing email inbox at desk"], { action: "clearing inbox" }),
  L("cleaning", ["dọn dẹp", "dọn nhà", "dọn phòng", "lau dọn", "cleaning", "declutter"], "tidying room",
    ["person tidying messy desk", "hands folding clothes into box"], { action: "folding clothes", environment: "home" }),
  L("cooking", ["nấu ăn", "nấu cơm", "vào bếp", "meal prep", "cooking", "bếp"], "home cooking",
    ["hands chopping vegetables kitchen", "person cooking at stove home kitchen"], { action: "chopping vegetables", environment: "home kitchen" }),
  L("drink_water", ["uống nước", "nước lọc", "bình nước", "drink water", "hydrate"], "glass of water",
    ["hand holding glass of water", "person drinking water from bottle"], { action: "drinking water" }),
  L("exercise", ["tập thể dục", "tập gym", "chạy bộ", "vận động", "gym", "workout", "exercise"], "person exercising",
    ["person stretching on yoga mat at home", "young person jogging in park morning"], { action: "stretching" }),
  L("walking", ["đi bộ", "đi dạo", "walk", "walking"], "person walking outside",
    ["person walking on sidewalk with headphones", "feet walking on park path"], { action: "walking", environment: "park path" }),
  L("commute", ["kẹt xe", "tắc đường", "đi làm", "xe máy", "commute", "traffic"], "motorbike traffic commute",
    ["motorbike traffic in vietnam street", "commuter waiting in traffic"], { environment: "city street", place: true }),
  L("breakfast", ["bữa sáng", "ăn sáng", "bánh mì", "breakfast"], "quick breakfast",
    ["hand holding banh mi sandwich", "quick breakfast on small table"], { action: "eating breakfast" }),
  L("snack_craving", ["đói", "thèm ăn", "ăn vặt", "hungry", "craving", "snack"], "late night snack craving",
    ["person opening fridge at night", "hand reaching for snack bag"], { action: "reaching for snack" }),
  L("checklist", ["việc cần làm", "danh sách việc", "to do", "todo", "checklist", "to-do list"], "to do checklist",
    ["hand ticking checklist on paper", "to do list notepad on desk"], { action: "ticking boxes" }),
  L("leaving_home", ["ra khỏi nhà", "ra khỏi cửa", "trước khi đi", "leaving home"], "person leaving home at door",
    ["person putting on shoes at front door", "hand opening apartment door"], { action: "opening door", environment: "front door" }),
  L("pocket", ["túi áo", "túi quần", "túi áo khoác", "trong túi", "pocket"], "jacket pocket",
    ["hand reaching into jacket pocket", "keys in coat pocket close up"], { action: "reaching into pocket" }),
  L("hook", ["móc treo", "móc nhựa", "móc khóa", "cái móc", "hook"], "key hook",
    ["keys hanging on wall hook", "small hook inside coat"], { neg: ["fishing", "fish hook", "boxing"] }),
  L("backpack", ["ba lô", "balo", "túi xách", "backpack", "túi"], "backpack packing",
    ["hands packing backpack on bed", "person zipping backpack"], { action: "packing bag" }),
  L("quick_timer", ["10 giây", "mười giây", "ba giây", "2 phút", "hai phút", "5 phút", "15 phút", "timer", "đồng hồ bấm giờ"], "stopwatch timer",
    ["hand holding stopwatch close up", "phone timer counting down"]),

  // ── Brain / emotion ──
  L("anxiety", ["lo âu", "lo lắng", "bồn chồn", "anxiety", "anxious"], "anxious person",
    ["anxious young person biting nails", "worried woman holding phone"], { action: "biting nails" }),
  L("stress", ["căng thẳng", "áp lực", "stress", "stressed", "pressure"], "stressed person at desk",
    ["stressed person hand on forehead at desk", "overwhelmed worker with papers"], { action: "hand on forehead", environment: "desk" }),
  L("overthinking", ["suy nghĩ quá nhiều", "nghĩ nhiều", "não drama", "overthink", "overthinking", "drama"], "overthinking person",
    ["person lying awake staring at ceiling", "pensive woman by window thinking"], { action: "staring thoughtfully" }),
  L("focus", ["tập trung", "chú ý", "deep work", "focus", "concentrate"], "focused person working",
    ["focused person working with headphones", "close up eyes focused on screen"], { action: "working with headphones", environment: "desk" }),
  L("breathing", ["hít thở", "thở sâu", "hít sâu", "thở", "breathe", "breathing"], "deep breathing",
    ["person breathing deeply eyes closed", "hands on chest calm breathing"], { action: "breathing deeply" }),
  L("meditation", ["thiền", "chánh niệm", "meditation", "meditate", "mindfulness"], "meditation",
    ["person meditating cross legged at home", "calm meditation by window light"], { action: "meditating", environment: "quiet room" }),
  L("brain", ["não", "bộ não", "não bộ", "trí nhớ", "brain", "memory"], "brain thinking",
    ["person touching temple thinking", "brain anatomy model on desk"], { action: "thinking" }),
  L("doomscroll", ["lướt điện thoại", "lướt mạng", "lướt tiktok", "lướt", "scroll", "scrolling", "doomscroll"], "person scrolling phone",
    ["thumb scrolling social feed on phone", "person scrolling phone on couch at night"], { action: "scrolling feed" }),
  L("social_media", ["mạng xã hội", "social media", "facebook", "tiktok", "instagram"], "social media feed on phone",
    ["hand holding phone with social media feed", "phone screen with likes and comments"]),
  L("sad", ["buồn", "tủi", "khóc", "sad", "cry"], "sad person", ["sad person sitting alone by window", "upset young woman hugging knees"]),
  L("relieved", ["nhẹ nhõm", "hạnh phúc", "thoải mái", "vui", "happy", "relieved"], "relieved smiling person",
    ["relieved smiling person exhaling", "happy young woman smiling at phone"], { action: "smiling" }),
  L("angry", ["tức giận", "giận", "cáu", "bực", "angry"], "angry frustrated person", ["frustrated person clenching fists", "annoyed person rolling eyes"]),
  L("tired", ["mệt", "mệt mỏi", "uể oải", "buồn ngủ", "tired", "exhausted"], "tired person",
    ["tired person yawning at desk", "exhausted student head on table"], { action: "yawning" }),
  L("give_up", ["bỏ cuộc", "muốn bỏ", "nản", "give up"], "discouraged person",
    ["discouraged person sitting on stairs", "person head down over notebook"]),
  L("self_talk", ["nói với bản thân", "tự nhủ", "self talk", "gương", "mirror"], "person talking to self in mirror",
    ["person looking at reflection in mirror", "young person giving self pep talk"], { action: "talking to reflection" }),
  L("motivation", ["động lực", "cố gắng", "kiên trì", "motivation"], "determined person",
    ["determined person tying shoes", "person writing goals with determination"]),
  L("regret", ["hối hận", "hối", "tiếc", "regret"], "regretful person",
    ["regretful person looking at shopping bags", "person facepalming after mistake"]),
  L("phone_addiction", ["nghiện điện thoại", "nghiện", "dopamine", "addiction"], "phone addiction",
    ["person unable to put phone down", "many phone notifications in hand"]),
  L("notifications", ["thông báo", "notification", "notifications"], "phone notifications",
    ["phone screen full of notifications", "hand holding buzzing phone"]),
  L("calm", ["bình tĩnh", "thư giãn", "nghỉ ngơi", "calm", "relax"], "calm relaxed person",
    ["calm person relaxing on sofa with tea", "person resting eyes closed in sunlight"], { action: "relaxing" }),

  // ── Gen Z work ──
  L("job_interview", ["phỏng vấn", "phỏng vấn xin việc", "interview", "job interview"], "job interview",
    ["young candidate in job interview across table", "handshake after job interview"], { environment: "office" }),
  L("cv_resume", ["hồ sơ xin việc", "sơ yếu lý lịch", "xin việc", "tìm việc", "cv", "resume"], "resume cv",
    ["hands holding printed resume", "person editing cv on laptop"], { action: "editing resume" }),
  L("boss", ["sếp", "quản lý", "boss", "manager", "leader"], "boss talking to employee",
    ["manager talking with young employee at desk", "employee nervously answering boss"], { environment: "office" }),
  L("deadline", ["kịp deadline", "trễ deadline", "chạy deadline", "hạn chót", "deadline"], "deadline rush",
    ["person working late against deadline", "calendar with deadline circled red"], { action: "rushing work" }),
  L("side_job", ["việc làm thêm", "làm thêm", "làm ngoài giờ", "part time", "freelance", "side hustle"], "side job",
    ["young person working part time cafe counter", "freelancer working laptop evening"], { action: "working" }),
  L("burnout", ["kiệt sức", "cháy sạch", "burnout", "burn out"], "burnout",
    ["exhausted worker slumped over laptop", "burnout person rubbing eyes at desk"], { action: "slumped over desk" }),
  L("remote_work", ["làm việc từ xa", "làm ở nhà", "work from home", "wfh", "remote"], "working from home",
    ["person working laptop on couch at home", "home office desk by window"], { action: "working on laptop", environment: "home" }),
  L("coworker", ["đồng nghiệp", "đồng đội", "coworker", "colleague", "team"], "coworkers",
    ["two coworkers chatting at desk", "colleagues laughing in office"], { environment: "office" }),
  L("office", ["văn phòng", "công ty", "chỗ làm", "office"], "office workspace",
    ["young worker at office desk", "open office workspace with people"], { environment: "office", neg: ["skyscraper"], place: true }),
  L("new_hire", ["nhân viên mới", "ngày đầu đi làm", "thực tập", "fresher", "intern", "internship"], "new employee first day",
    ["nervous new employee first day office", "intern receiving instructions at desk"]),
  L("answering_boss", ["làm được không", "em làm được", "trả lời", "answer"], "employee answering a question",
    ["employee thinking before answering manager", "person replying thoughtfully in meeting"]),
  L("productivity", ["năng suất", "hiệu quả", "productivity", "productive"], "productive desk",
    ["organized desk with planner and laptop", "person checking off tasks productively"]),
  L("presentation", ["thuyết trình", "presentation", "slide"], "presentation",
    ["young person presenting slides to team", "hands holding presentation clicker"]),
  L("quit_job", ["nghỉ việc", "nghỉ làm", "quit", "resign"], "quitting job",
    ["person carrying box leaving office", "resignation letter on desk"]),

  // ── Light relationships ──
  L("friends", ["bạn bè", "bạn thân", "hội bạn", "đứa bạn", "friends", "best friend"], "friends together",
    ["friends laughing together at cafe", "two friends talking on bench"]),
  L("texting", ["nhắn tin", "tin nhắn", "texting", "message", "chat"], "texting on phone",
    ["hands typing message on phone", "chat bubbles on phone screen"], { action: "typing message" }),
  L("short_reply", ["trả lời ngắn", "đã xem", "seen", "oke", "ok"], "short text reply on phone",
    ["phone screen with short ok reply", "person frowning at short text message"]),
  L("argument", ["cãi nhau", "tranh cãi", "giận nhau", "argue", "argument", "fight"], "couple arguing",
    ["two people arguing at home", "friends in tense conversation"]),
  L("apology", ["xin lỗi", "làm lành", "sorry", "apologize"], "apologizing",
    ["person apologizing to friend", "hands reaching out to make up"]),
  L("dating", ["hẹn hò", "người yêu", "crush", "dating"], "dating couple",
    ["young couple on coffee date", "couple walking holding hands"]),
  L("family", ["gia đình", "bố mẹ", "ba mẹ", "family", "parents"], "family at home",
    ["family dinner at home table", "young adult hugging parent"], { environment: "home" }),
  L("decline_invite", ["từ chối", "lời mời", "nói không", "say no", "decline"], "politely declining invitation",
    ["person politely declining invitation on phone", "hand gesture saying no kindly"]),
  L("silence", ["im lặng", "không nói gì", "silence"], "quiet listening",
    ["person listening quietly to friend", "two people sitting in calm silence"]),
  L("comfort", ["an ủi", "lắng nghe", "ôm", "comfort", "support", "listen"], "comforting friend",
    ["friend comforting with hand on shoulder", "two friends hugging"]),
  L("hangout", ["đi chơi", "tụ tập", "tiệc", "hangout", "party"], "friends hangout",
    ["friends hanging out at night market", "small party with friends at home"]),
  L("gift", ["tặng quà", "sinh nhật", "quà", "gift", "birthday"], "gift box",
    ["hands giving wrapped gift", "birthday gift on table"]),
  L("phone_call", ["gọi điện", "cuộc gọi", "phone call"], "phone call",
    ["person talking on phone call", "phone incoming call in hand"]),
  L("lonely", ["cô đơn", "một mình", "lonely", "alone"], "person alone", ["person sitting alone in cafe", "lonely person by window at dusk"]),
  L("couple", ["cặp đôi", "couple"], "couple", ["couple laughing together", "couple sharing coffee"]),

  // ── Generic ──
  L("clock_time", ["thời gian", "đồng hồ", "giờ", "time", "clock"], "clock time",
    ["wall clock close up", "hand checking wristwatch"]),
  L("calendar", ["lịch hẹn", "lịch trình", "ngày mai", "tuần sau", "lịch", "calendar", "schedule"], "calendar planning",
    ["hand marking date on calendar", "phone calendar app close up"], { action: "marking calendar" }),
  L("goal", ["mục tiêu", "kế hoạch", "goal", "goals", "plan"], "goal planning",
    ["person writing goals in notepad", "sticky notes goals on wall"], { action: "writing goals" }),
  L("habit", ["thói quen", "mỗi ngày", "hằng ngày", "hàng ngày", "habit", "habits", "routine"], "daily habit routine",
    ["habit tracker checklist on paper", "person repeating daily routine"]),
  L("book", ["đọc sách", "sách", "đọc", "book", "books", "reading"], "reading book",
    ["person reading book cozy chair", "open book pages on desk"], { action: "reading" }),
  L("learning", ["học tập", "ôn thi", "học", "study", "studying", "learn"], "studying",
    ["student studying with notes at desk", "hands highlighting notes"], { action: "studying" }),
  L("idea", ["ý tưởng", "sáng tạo", "bóng đèn", "idea", "creative"], "idea moment",
    ["person with sudden idea at desk", "light bulb sketch on paper"], { literal: false, conf: 0.5 }),
  L("question", ["câu hỏi", "tại sao", "vì sao", "hỏi", "question", "why"], "curious questioning person",
    ["curious person tilting head", "question mark sticky note"], { literal: false, conf: 0.45 }),
  L("life_tip", ["bí kíp", "mẹo", "life hack", "hack", "tip", "tips"], "life hack tip",
    ["hand writing tip on sticky note", "person sharing quick tip"], { literal: false, conf: 0.45 }),
  L("success", ["thành công", "hoàn thành", "xong", "success", "done"], "task completed",
    ["hand ticking final checkbox", "person celebrating at desk"]),
  L("mistake", ["sai lầm", "làm sai", "sai", "lỗi", "mistake", "fail"], "mistake",
    ["person facepalming after mistake", "crossed out note on paper"]),
  L("waste", ["lãng phí", "hoang phí", "vung tiền", "phí", "waste", "wasted"], "wasted money",
    ["money slipping through fingers", "trash bin with receipts"]),
  L("money_loss", ["mất tiền", "thua lỗ", "lỗ", "mất", "loss"], "losing money",
    ["empty wallet turned upside down", "worried person checking bank balance"]),
  L("embarrassed", ["mất mặt", "xấu hổ", "ngại", "awkward", "embarrassed"], "embarrassed person",
    ["embarrassed person covering face", "awkward smile in meeting"]),
  L("weekend", ["cuối tuần", "thứ bảy", "chủ nhật", "weekend"], "weekend relaxing",
    ["person relaxing on weekend morning bed", "weekend brunch with friends"]),
  L("night", ["ban đêm", "buổi tối", "tối", "đêm", "night", "evening"], "night at home",
    ["room lit by desk lamp at night", "window city lights at night"], { environment: "night" }),
  L("city_street", ["đường phố", "thành phố", "sài gòn", "hà nội", "phố", "street", "city"], "city street",
    ["busy vietnam street with motorbikes", "sidewalk cafe street"], { environment: "street", place: true }),
  L("home", ["ở nhà", "phòng ngủ", "nhà", "home", "bedroom"], "cozy home",
    ["cozy apartment living room", "bedroom with soft daylight"], { environment: "home" }),
  L("music", ["âm nhạc", "tai nghe", "nhạc", "music", "headphones"], "listening to music",
    ["person wearing headphones smiling", "hand holding earbuds"], { action: "listening" }),
  L("nature", ["thiên nhiên", "công viên", "cây xanh", "park", "nature"], "park nature",
    ["green park path morning", "person sitting under tree"], { environment: "park", place: true }),
  L("chart", ["phần trăm", "biểu đồ", "tỷ lệ", "thống kê", "chart", "percent"], "simple chart on paper",
    ["hand pointing at bar chart on paper", "pie chart sketch notebook"]),
  L("health", ["sức khỏe", "sức khoẻ", "bác sĩ", "health", "doctor"], "healthy lifestyle",
    ["person preparing healthy meal", "doctor talking with patient"]),
  L("screen_time", ["màn hình", "mỏi mắt", "ánh sáng xanh", "screen time", "blue light", "screen"], "screen time",
    ["person rubbing tired eyes in front of screen", "phone screen time report"]),
  L("headache", ["đau đầu", "nhức đầu", "headache"], "headache", ["person with headache holding temples", "tired person massaging forehead"]),
  L("funny", ["buồn cười", "xàm", "hài", "cười", "funny", "laugh"], "person laughing",
    ["young person laughing at phone", "friends laughing out loud"], { literal: false, conf: 0.5 }),
  L("surprise", ["bất ngờ", "ngạc nhiên", "sốc", "surprise", "shock", "wow"], "surprised person",
    ["surprised person looking at phone", "shocked face hands on cheeks"]),
  L("decision", ["quyết định", "lựa chọn", "chọn", "decide", "choice"], "making a decision",
    ["person choosing between two options", "hand hovering between two items"]),
  L("write_reason", ["viết một câu", "lý do", "viết", "reason"], "writing a reason",
    ["hand writing one line on sticky note", "person writing short note at desk"], { action: "writing" }),
  L("desk", ["bàn làm việc", "góc làm việc", "desk", "workspace"], "desk workspace",
    ["tidy desk workspace top view", "person sitting at home desk"], { environment: "desk" }),
  L("coins", ["tiền xu", "đồng xu", "coin", "coins"], "coins", ["stack of coins on table", "hand holding coins"]),
  L("plants", ["cây cảnh", "chậu cây", "plant", "plants"], "house plant", ["hand watering house plant", "small plant on desk"]),
  L("tea", ["trà", "ấm trà", "tea"], "cup of tea", ["hand holding warm cup of tea", "tea cup on table by window"], { action: "sipping tea" }),

  // ── CTA ──
  L("follow_cta", ["theo dõi", "follow", "subscribe"], "hand tapping follow button on phone",
    ["finger tapping follow button on phone screen", "phone profile page follow button"], { action: "tapping follow" }),
  L("save_cta", ["lưu lại", "save lại", "lưu", "save", "bookmark"], "hand tapping save button on phone",
    ["finger tapping save bookmark on phone screen", "hand holding phone saving video"], { action: "tapping save" }),
  L("comment_cta", ["bình luận", "comment"], "typing a comment on phone",
    ["thumb typing comment on phone", "phone comments section close up"], { action: "typing comment" }),
  L("share_cta", ["chia sẻ", "chia cho", "gửi cho", "share"], "sharing video with friend on phone",
    ["hand tapping share button on phone", "friend showing phone video to friend"], { action: "tapping share" }),
];

/** Phrases consumed so their syllables do not trigger wrong concepts. */
const STOP_PHRASES = ["ví dụ", "chẳng hạn", "xàm nhưng có tâm", "bây giờ", "giờ đây", "thay vì", "có tâm", "vì vậy", "phải không"];

/** Number of distinct concept keys in the lexicon. */
export const LEXICON_SIZE = new Set(LEXICON.map((e) => e.key)).size;

const ALGO_BRIEF_RE =
  /thuat toan|algorithm|bubble sort|quick sort|merge sort|binary search|linear search|big o|hash map|linked list|gradient|recursion|bfs|dfs|stack vs|queue|o\(n/;

export function isAlgorithmVisualBrief(ctx?: {
  brandId?: string;
  nicheId?: string;
  topic?: string;
} | null): boolean {
  if (!ctx) return false;
  if (ctx.brandId === "xam-nhung-co-tam") return true;
  if (ctx.nicheId && ALGO_NICHES.has(ctx.nicheId)) return true;
  return ALGO_BRIEF_RE.test(foldVietnamese(ctx.topic || ""));
}

interface Tok {
  raw: string;
  fold: string;
}

interface CompiledTerm {
  entry: LexEntry | null;
  toks: Tok[];
}

function tokens(text: string): Tok[] {
  return String(text ?? "")
    .normalize("NFC")
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((raw) => ({ raw, fold: foldVietnamese(raw) }));
}

const INDEX = (() => {
  const map = new Map<string, CompiledTerm[]>();
  const add = (entry: LexEntry | null, term: string) => {
    const toks = tokens(term);
    if (!toks.length) return;
    const list = map.get(toks[0].fold) ?? [];
    list.push({ entry, toks });
    map.set(toks[0].fold, list);
  };
  for (const p of STOP_PHRASES) add(null, p);
  for (const e of LEXICON) for (const t of e.terms) add(e, t);
  for (const list of map.values()) list.sort((a, b) => b.toks.length - a.toks.length);
  return map;
})();

/**
 * Accented text must match exactly; unaccented text matches the folded term,
 * except short single syllables (ví/vì, não/nào) that are ambiguous without tones.
 */
function tokMatches(term: Tok, text: Tok, multi: boolean): boolean {
  if (term.raw === text.raw) return true;
  if (text.raw !== text.fold) return false;
  if (term.fold !== text.fold) return false;
  return multi || term.fold.length >= 4;
}

function contextOk(entry: LexEntry, toks: Tok[], at: number, len: number): boolean {
  if (!entry.context) return true;
  const lo = Math.max(0, at - 3);
  const hi = Math.min(toks.length, at + len + 4);
  const around = ` ${toks.slice(lo, at).concat(toks.slice(at + len, hi)).map((t) => t.fold).join(" ")} `;
  return entry.context.some((c) => around.includes(` ${c} `));
}

interface Hit {
  entry: LexEntry;
  pos: number;
  multi: boolean;
}

function lexiconHits(text: string): Hit[] {
  const toks = tokens(text);
  const hits: Hit[] = [];
  for (let i = 0; i < toks.length; ) {
    const cands = INDEX.get(toks[i].fold) ?? [];
    let matched: CompiledTerm | null = null;
    for (const c of cands) {
      if (i + c.toks.length > toks.length) continue;
      const multi = c.toks.length > 1;
      if (!c.toks.every((t, k) => tokMatches(t, toks[i + k], multi))) continue;
      if (c.entry && !contextOk(c.entry, toks, i, c.toks.length)) continue;
      matched = c;
      break;
    }
    if (!matched) {
      i++;
      continue;
    }
    if (matched.entry) hits.push({ entry: matched.entry, pos: i, multi: matched.toks.length > 1 });
    i += matched.toks.length;
  }
  return hits;
}

function round2(n: number): number {
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
}

function toConcept(e: LexEntry, confidence: number, source: VisualConcept["source"]): VisualConcept {
  const c: VisualConcept = {
    key: e.key,
    subject: e.subject,
    negativeTerms: uniq([...(e.neg ?? []), ...NOISE, ...(e.place ? [] : ARCH)]),
    queries: e.queries.slice(0, 4),
    literal: e.literal ?? true,
    confidence: round2(Math.max(0, Math.min(1, confidence))),
    source,
  };
  if (e.action) c.action = e.action;
  if (e.environment) c.environment = e.environment;
  return c;
}

const MAX_CONCEPTS = 5;

function conceptsFromHits(hits: Hit[], source: VisualConcept["source"], scale: number, cap: number): VisualConcept[] {
  const out: VisualConcept[] = [];
  const seen = new Set<string>();
  for (const h of hits) {
    if (seen.has(h.entry.key)) continue;
    seen.add(h.entry.key);
    const base = h.entry.conf ?? (h.multi ? 0.85 : 0.7);
    out.push(toConcept(h.entry, Math.min(cap, base * scale), source));
    if (out.length >= MAX_CONCEPTS) break;
  }
  return out;
}

const SYMBOLIC: Record<NarrativePurpose, { subject: string; action?: string; queries: string[] }> = {
  hook: { subject: "surprised person looking at phone", action: "reacting", queries: ["surprised person looking at phone screen", "shocked young woman holding phone"] },
  context: { subject: "person thinking at desk", action: "thinking", queries: ["person thinking at desk with notepad", "young person pondering by window"] },
  problem: { subject: "frustrated person hand on forehead", action: "hand on forehead", queries: ["frustrated person hand on forehead", "stressed young person at desk"] },
  explanation: { subject: "hands writing steps on paper", action: "writing", queries: ["hands writing step list on paper", "person explaining with notepad"] },
  example: { subject: "hands demonstrating on phone", action: "demonstrating", queries: ["hands demonstrating on phone screen close up", "person showing example on notepad"] },
  evidence: { subject: "hand pointing at chart", action: "pointing", queries: ["hand pointing at chart on paper", "notes with highlighted numbers"] },
  emphasis: { subject: "person pointing at camera", action: "pointing", queries: ["person pointing finger close up", "hand raising index finger"] },
  transition: { subject: "hand turning notepad page", action: "turning page", queries: ["hand flipping notepad page", "person walking through doorway"] },
  payoff: { subject: "relieved smiling person", action: "smiling", queries: ["relieved smiling person", "happy young person exhaling with relief"] },
  cta: { subject: "hand tapping save button on phone", action: "tapping screen", queries: ["hand tapping save button on phone screen", "finger tapping follow button on phone"] },
};

/** Faceless diagram fallbacks — MathBits / algorithm briefs only. */
const ALGO_SYMBOLIC: Record<NarrativePurpose, { subject: string; action?: string; queries: string[] }> = {
  hook: {
    subject: "algorithm puzzle diagram with highlighted bars",
    action: "revealing problem",
    queries: [
      "algorithm puzzle unordered array bars diagram teal",
      "computer science hook diagram chalkboard no people",
    ],
  },
  context: {
    subject: "algorithm overview board with labeled steps",
    action: "framing steps",
    queries: [
      "algorithm overview steps on chalkboard teal",
      "data structure context diagram vertical no people",
    ],
  },
  problem: {
    subject: "wrong algorithm path crossed out on board",
    action: "showing mistake",
    queries: [
      "crossed out wrong sorting path on algorithm board",
      "incorrect array order marked red diagram no people",
    ],
  },
  explanation: {
    subject: "algorithm step diagram with arrows",
    action: "explaining step",
    queries: [
      "algorithm step by step arrows on teal board",
      "array bars with swap arrows educational diagram no people",
    ],
  },
  example: {
    subject: "small numbered array example on diagram",
    action: "walking example",
    queries: [
      "small numbered array example algorithm diagram",
      "worked example sorting four elements chalkboard no people",
    ],
  },
  evidence: {
    subject: "complexity comparison chart on board",
    action: "showing evidence",
    queries: [
      "big O comparison chart algorithm board",
      "complexity bars evidence diagram teal no people",
    ],
  },
  emphasis: {
    subject: "highlighted key algorithm rule on board",
    action: "emphasizing rule",
    queries: [
      "highlighted algorithm rule box on chalkboard",
      "key insight callout on data structure diagram no people",
    ],
  },
  transition: {
    subject: "algorithm beat transition arrows",
    action: "moving to next step",
    queries: [
      "algorithm transition arrows between steps diagram",
      "next step chevron on teal algorithm board no people",
    ],
  },
  payoff: {
    subject: "sorted array success diagram",
    action: "showing result",
    queries: [
      "sorted array bars success diagram teal",
      "algorithm solved checkmark on chalkboard no people",
    ],
  },
  cta: {
    subject: "algorithm series follow card diagram",
    action: "invite follow",
    queries: [
      "algorithm series icon board teal no people",
      "computer science tip card diagram vertical 9:16",
    ],
  },
};

function symbolicFallback(purpose: NarrativePurpose, algo = false): VisualConcept {
  const table = algo ? ALGO_SYMBOLIC : SYMBOLIC;
  const s = table[purpose] ?? table.explanation;
  const c: VisualConcept = {
    key: `symbolic_${table[purpose] ? purpose : "explanation"}`,
    subject: s.subject,
    negativeTerms: uniq([...NOISE, ...ARCH, ...(algo ? ALGO_NEG : [])]),
    queries: s.queries.slice(),
    literal: false,
    confidence: 0.3,
    source: "symbolic_fallback",
  };
  if (s.action) c.action = s.action;
  if (algo) c.environment = "algorithm diagram board";
  return c;
}

/** Concepts for one narration segment, ordered by position in the text. */
export const conceptsForText: ConceptsForText = (text, ctx) => {
  const algo = isAlgorithmVisualBrief(ctx);
  const purpose = ctx?.purpose ?? "explanation";
  const pack = (hits: Hit[], source: VisualConcept["source"], scale: number, cap: number) =>
    conceptsFromHits(
      algo ? hits.filter((h) => h.entry.domain === "algorithm") : hits,
      source,
      scale,
      cap
    );
  // Algorithm briefs: never fall back to lifestyle lexicon (facepalm / coffee / curious person).
  const directHits = lexiconHits(text);
  const topicHits = lexiconHits(ctx?.topic ?? "");
  const direct = pack(directHits, "lexicon", 1, 1);
  const topic = () => pack(topicHits, "topic", 0.6, 0.5).slice(0, 2);

  if (algo) {
    const prefer = direct.length ? direct : topic();
    if (prefer.length && !prefer.some((c) => c.literal)) {
      const lead = topic().filter((c) => c.literal && !prefer.some((d) => d.key === c.key));
      const merged = [...lead, ...prefer].slice(0, MAX_CONCEPTS);
      if (merged.length) return merged;
    }
    if (prefer.length) return prefer.slice(0, MAX_CONCEPTS);
    return [symbolicFallback(purpose, true)];
  }

  // Only symbolic words ("câu hỏi", "bất ngờ") → lead with the topic's literal subject,
  // otherwise a hook opens on a stock "curious person" unrelated to the video.
  if (direct.length && !direct.some((c) => c.literal)) {
    const lead = topic().filter((c) => c.literal && !direct.some((d) => d.key === c.key));
    return [...lead, ...direct].slice(0, MAX_CONCEPTS);
  }
  if (direct.length) return direct;
  return [...topic(), symbolicFallback(purpose, false)];
};
