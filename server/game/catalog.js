// Danh mục trò chơi: vật phẩm, tùy chỉnh nhân vật, tên đội, thiết lập mặc định
'use strict';

const ITEMS = {
  speed: { name: 'Giày siêu tốc', desc: 'Tăng tốc di chuyển trong 4 giây.', dur: 4 },
  bubble: { name: 'Khiên bong bóng', desc: 'Bảo vệ nhân vật trước va chạm trong 6 giây.', dur: 6 },
  spring: { name: 'Giày lò xo', desc: 'Nhảy cao hơn trong 8 giây.', dur: 8 },
  clock: { name: 'Đồng hồ thần kỳ', desc: 'Chướng ngại vật chậm lại với riêng em trong 6 giây.', dur: 6 },
  portal: { name: 'Cổng dịch chuyển', desc: 'Dịch chuyển vượt lên một đoạn đường (không qua được cổng đang đóng).', dur: 0 },
  magnet: { name: 'Nam châm', desc: 'Hút các đồng vàng ở gần trong 8 giây.', dur: 8 },
  gift: { name: 'Hộp quà bí ẩn', desc: 'Mở ra một vật phẩm ngẫu nhiên miễn phí.', dur: 0 },
  wings: { name: 'Cánh thần kỳ', desc: 'Lướt nhẹ qua khoảng trống trong 3 giây.', dur: 3 },
  revive: { name: 'Vé hồi sinh', desc: 'Khi gặp sự cố, quay lại ngay chỗ đứng an toàn gần nhất.', dur: 0 },
};
const ITEM_KEYS = Object.keys(ITEMS);

// tùy chỉnh nhân vật (nguyên bản): màu thân, trang phục, kiểu tóc, mũ, phụ kiện
const LOOKS = {
  colors: ['#ff6b8a', '#ffb347', '#ffe066', '#7bdc6b', '#4fd1c5', '#5aa9ff', '#8f7bff', '#d77bff', '#ff8fd1', '#ffffff', '#9b6b4a', '#3a3a5a'],
  outfits: { none: 'Không', tee: 'Áo phông', overall: 'Quần yếm', cape: 'Áo choàng', suit: 'Áo phi hành gia', dress: 'Váy xòe', hoodie: 'Áo khoác mũ' },
  hairs: { none: 'Không', tuft: 'Tóc chỏm', bob: 'Tóc ngắn', pony: 'Đuôi ngựa', curly: 'Tóc xoăn', spiky: 'Tóc dựng' },
  hats: { none: 'Không', cap: 'Mũ lưỡi trai', beanie: 'Mũ len', wizard: 'Mũ phù thủy', helmet: 'Mũ bảo hiểm', bunny: 'Tai thỏ', conical: 'Nón lá', flower: 'Vòng hoa' },
  accs: { none: 'Không', glasses: 'Kính tròn', scarf: 'Khăn quàng', backpack: 'Ba lô', wingsAcc: 'Cánh bướm', bowtie: 'Nơ cổ', star: 'Huy hiệu sao' },
};
function sanitizeLook(l) {
  l = l && typeof l === 'object' ? l : {};
  const pick = (v, obj, d) => (Object.prototype.hasOwnProperty.call(obj, v) ? v : d);
  return {
    color: Math.max(0, Math.min(LOOKS.colors.length - 1, Math.floor(+l.color || 0))),
    color2: Math.max(0, Math.min(LOOKS.colors.length - 1, Math.floor(+l.color2 || 5))),
    outfit: pick(l.outfit, LOOKS.outfits, 'tee'), hair: pick(l.hair, LOOKS.hairs, 'tuft'),
    hat: pick(l.hat, LOOKS.hats, 'none'), acc: pick(l.acc, LOOKS.accs, 'none'),
  };
}

const TEAM_NAMES = ['Đội Cầu Vồng', 'Đội Sao Băng', 'Đội Mây Hồng', 'Đội Sóng Biển', 'Đội Rừng Xanh', 'Đội Mặt Trời', 'Đội Bong Bóng', 'Đội Kẹo Ngọt'];
const TEAM_COLORS = ['#ff5fa2', '#5aa9ff', '#ffb347', '#4fd1c5', '#7bdc6b', '#ffd23f', '#a78bfa', '#ff7a59'];

const DEFAULT_SETTINGS = {
  mode: 'individual', // individual | team | class
  teamCount: 4,
  rounds: ['hammer', 'bridge', 'balls', 'maze', 'tower'],
  perRound: 0, // 0 = tự chia đều số câu cho các vòng đã chọn
  autoAdvance: false, // false: giáo viên bấm chuyển câu; true: tự động
  runSeconds: 45, // thời gian chạy tối đa giữa hai trạm khi tự động
  wrongDelay: 5, // giây chờ mở cổng khi trả lời chưa đúng
  speedBonus: true,
  showLeaderboard: true,
  shuffleQuestions: false,
  shuffleOptions: true,
  endWhenAllAnswered: true,
  randomEvents: true,
  showExplanation: true,
  requireStudentCode: false,
  allowAuto: true, // học sinh được bật chế độ tự động điều khiển
  forceAuto: false, // giáo viên bật tự động cho cả lớp
  unityThreshold: 80, // % cả lớp đúng một câu để mở cầu vồng đoàn kết (chế độ cả lớp)
  classGoal: 70, // % mục tiêu độ chính xác của cả lớp
};

module.exports = { ITEMS, ITEM_KEYS, LOOKS, sanitizeLook, TEAM_NAMES, TEAM_COLORS, DEFAULT_SETTINGS };
