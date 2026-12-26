// NUS faculties and degrees for the first-time questions, with the ZJU departments
// closest to each. Degree names were read on 27 December 2026 from
// https://chs.nus.edu.sg/programmes/, https://cde.nus.edu.sg/undergraduate/programmes/
// and https://www.nus.edu.sg/oam/undergraduate-programmes. A few older degrees are
// kept for students who started earlier. The closest departments are our own guess
// and only decide what a student sees first. Students can type a degree we miss.
const list = (text) =>
  Object.fromEntries(
    text
      .trim()
      .split("\n")
      .map((line) => {
        const [name, near = ""] = line.split("|").map((x) => x.trim());
        return [name, near.split(" ").filter(Boolean)];
      }),
  );
const math = "数学科学学院";
const society = "社会学系 公共管理学院";
const letters = "文学院 历史学院 哲学学院";
export const faculties = {
  "Humanities and Sciences": list(`
    Anthropology | ${society} 历史学院
    Chemistry | 化学系 高分子科学与工程学系
    Chinese Languages and Cultures | 文学院 历史学院
    Chinese Studies (Bilingual) | 文学院 历史学院
    Communications and New Media | 传媒与国际文化学院
    Data Science and Applied AI | ${math} 计算机科学与技术学院 人工智能学院
    Data Science and Analytics | ${math} 计算机科学与技术学院
    Data Science and Economics | ${math} 经济学院
    Economics | 经济学院 管理学院
    English Language and Linguistics | 外国语学院
    English Literature | 外国语学院 文学院
    Environmental Studies | 环境与资源学院 公共管理学院
    Food Science and Technology | 生物系统工程与食品科学学院
    Geography | 地球科学学院 公共管理学院
    Geospatial Intelligence | 地球科学学院 计算机科学与技术学院
    Global Studies | 公共管理学院 传媒与国际文化学院
    History | 历史学院
    Japanese Studies | 外国语学院 历史学院
    Life Sciences | 生命科学学院 农业与生物技术学院 基础医学系
    Malay Studies | 历史学院 社会学系
    Mathematics | ${math}
    Pharmaceutical Science | 药学院 化学系
    Philosophy | 哲学学院
    Philosophy, Politics, and Economics | 哲学学院 公共管理学院 经济学院
    Physics | 物理学院
    Political Science | 公共管理学院
    Psychology | 心理与行为科学系
    Quantitative Finance | ${math} 经济学院
    Social Work | ${society}
    Sociology | ${society}
    South Asian Studies | 历史学院 社会学系
    Southeast Asian Studies | 历史学院 社会学系
    Statistics | ${math}
    Theatre and Performance Studies | 艺术与考古学院 传媒与国际文化学院
  `),
  Computing: list(`
    Artificial Intelligence | 人工智能学院 计算机科学与技术学院
    Business Analytics | 计算机科学与技术学院 管理学院 ${math}
    Business Artificial Intelligence Systems | 计算机科学与技术学院 管理学院
    Computer Engineering | 计算机科学与技术学院 信息与电子工程学院
    Computer Science | 计算机科学与技术学院 人工智能学院 软件学院
    Information Security | 计算机科学与技术学院 软件学院
    Information Systems | 计算机科学与技术学院 管理学院
  `),
  "Design and Engineering": list(`
    Architecture | 建筑工程学院
    Biomedical Engineering | 生物医学工程与仪器科学学院
    Chemical Engineering | 化学工程与生物工程学院
    Civil Engineering | 建筑工程学院
    Computer Engineering | 计算机科学与技术学院 信息与电子工程学院
    Electrical Engineering | 电气工程学院 信息与电子工程学院 控制科学与工程学院
    Engineering Science | 物理学院 光电科学与工程学院 机械工程学院
    Environmental and Sustainability Engineering | 环境与资源学院 能源工程学院
    Industrial Design | 计算机科学与技术学院 艺术与考古学院
    Industrial and Systems Engineering | 管理学院 机械工程学院 控制科学与工程学院
    Infrastructure and Project Management | 建筑工程学院 管理学院
    Landscape Architecture | 农业与生物技术学院 建筑工程学院
    Materials Science and Engineering | 材料科学与工程学院 高分子科学与工程学系
    Mechanical Engineering | 机械工程学院 能源工程学院 航空航天学院
    Robotics and Machine Intelligence | 控制科学与工程学院 机械工程学院 人工智能学院
  `),
  Business: list(`
    Accountancy | 管理学院 经济学院
    Business Administration | 管理学院 经济学院
    Real Estate | 公共管理学院 建筑工程学院 管理学院
  `),
  Law: list("Law | 光华法学院"),
  Medicine: list("Medicine | 基础医学系 临床医学系 医学院 公共卫生学院"),
  Nursing: list("Nursing | 医学院 临床医学系 公共卫生学院"),
  Pharmacy: list("Pharmacy | 药学院"),
  Dentistry: list("Dentistry | 口腔医学系"),
  Music: list("Music | 艺术与考古学院 公共体育与艺术部"),
};
export const degrees = Object.assign({}, ...Object.values(faculties));
// ZJU departments close to a student's degrees. Without a degree, use the faculty
// only when it has few enough degrees to say something useful.
export function nearDepartments({ faculty, degrees: mine = [] } = {}) {
  const chosen = mine.flatMap((d) => degrees[d] || []);
  const all = Object.values(faculties[faculty] || {});
  return new Set(chosen.length ? chosen : all.length < 10 ? all.flat() : []);
}
// Codes that a degree's own NUS modules start with.
const codes = list(`
  Anthropology | AN
  Chemistry | CM
  Chinese Languages and Cultures | CL CH
  Chinese Studies (Bilingual) | CH CL
  Communications and New Media | NM
  Data Science and Applied AI | DSA ST
  Data Science and Analytics | DSA ST
  Data Science and Economics | DSE DSA EC ST
  Economics | EC
  English Language and Linguistics | EL
  English Literature | EN
  Environmental Studies | ENV
  Food Science and Technology | FST
  Geography | GE
  Global Studies | GL
  History | HY
  Japanese Studies | JS
  Life Sciences | LSM
  Malay Studies | MS
  Mathematics | MA
  Philosophy | PH
  Philosophy, Politics, and Economics | PH PS EC
  Physics | PC
  Political Science | PS
  Psychology | PL
  Quantitative Finance | QF MA
  Social Work | SW
  Sociology | SC
  South Asian Studies | SN
  Southeast Asian Studies | SE
  Statistics | ST
  Theatre and Performance Studies | TS
  Business Analytics | BT IS
  Computer Engineering | CG CS EE
  Computer Science | CS
  Information Security | CS IS
  Information Systems | IS
  Architecture | AR
  Biomedical Engineering | BN
  Chemical Engineering | CN
  Civil Engineering | CE
  Electrical Engineering | EE
  Environmental and Sustainability Engineering | ESE
  Industrial Design | ID
  Industrial and Systems Engineering | IE
  Infrastructure and Project Management | PF
  Landscape Architecture | LAD LA
  Materials Science and Engineering | MLE
  Mechanical Engineering | ME
  Robotics and Machine Intelligence | RB ME
  Accountancy | ACC
  Business Administration | FIN MKT MNO DOS BSP
  Real Estate | RE
  Law | LL LC
  Nursing | NUR
  Pharmacy | PR
  Music | MUA
`);
export const degreeCodes = ({ degrees: mine = [] } = {}) =>
  mine.flatMap((d) => codes[d] || []);
export const degreesWithCodes = Object.keys(codes);
const science = new Set([
  "Chemistry",
  "Data Science and Applied AI",
  "Data Science and Analytics",
  "Food Science and Technology",
  "Life Sciences",
  "Mathematics",
  "Pharmaceutical Science",
  "Physics",
  "Quantitative Finance",
  "Statistics",
]);
// Degrees run by both Science and Arts and Social Sciences get the general answer.
const shared = new Set([
  "Data Science and Economics",
  "Environmental Studies",
  "Geospatial Intelligence",
]);
// Which guide answer explains mapping for this student.
export function mappingAnswer({ faculty, degrees: mine = [] } = {}) {
  const known = {
    Computing: "computing",
    "Design and Engineering": "cde",
    Business: "business",
    Law: "law",
  }[faculty];
  if (known) return "mapping-" + known;
  if (!faculty) return "mapping";
  if (faculty !== "Humanities and Sciences") return "mapping-other";
  const [first] = mine;
  if (!degrees[first] || shared.has(first)) return "mapping";
  return science.has(first) ? "mapping-science" : "mapping-fass";
}
