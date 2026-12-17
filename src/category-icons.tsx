import { StyleSheet, View } from 'react-native';
import { Icon } from './ui';
import type { IconName } from './ui';

type Visual = { icon: IconName; color: string; background: string };

export const categoryPresets: readonly { name: string; kind: 'expense' | 'income'; parentName?: string }[] = [
  { name: 'Đi chợ', kind: 'expense', parentName: 'Ăn uống' },
  { name: 'Cà phê', kind: 'expense', parentName: 'Ăn uống' },
  { name: 'Ăn sáng', kind: 'expense', parentName: 'Ăn uống' },
  { name: 'Điện nước', kind: 'expense', parentName: 'Hóa đơn' },
  { name: 'Điện thoại', kind: 'expense', parentName: 'Hóa đơn' },
  { name: 'Internet', kind: 'expense', parentName: 'Hóa đơn' },
  { name: 'Sửa chữa', kind: 'expense', parentName: 'Nhà cửa' },
  { name: 'Đồ gia dụng', kind: 'expense', parentName: 'Nhà cửa' },
  { name: 'Xăng xe', kind: 'expense', parentName: 'Di chuyển' },
  { name: 'Gửi xe', kind: 'expense', parentName: 'Di chuyển' },
  { name: 'Trang phục', kind: 'expense', parentName: 'Mua sắm' },
  { name: 'Làm đẹp', kind: 'expense', parentName: 'Mua sắm' },
  { name: 'Thuốc', kind: 'expense', parentName: 'Sức khỏe' },
  { name: 'Bảo hiểm', kind: 'expense', parentName: 'Sức khỏe' },
  { name: 'Thể thao', kind: 'expense', parentName: 'Sức khỏe' },
  { name: 'Con cái', kind: 'expense', parentName: 'Gia đình' },
  { name: 'Quà tặng', kind: 'expense', parentName: 'Gia đình' },
  { name: 'Học phí', kind: 'expense', parentName: 'Học tập' },
  { name: 'Vui chơi', kind: 'expense', parentName: 'Giải trí' },
  { name: 'Du lịch', kind: 'expense', parentName: 'Giải trí' },
  { name: 'Lương', kind: 'income' },
  { name: 'Thưởng', kind: 'income' },
  { name: 'Kinh doanh', kind: 'income', parentName: 'Thu khác' },
  { name: 'Hoàn tiền', kind: 'income', parentName: 'Thu khác' },
  { name: 'Lãi tiết kiệm', kind: 'income', parentName: 'Thu khác' },
];

const parentMappingRules: readonly { kind: 'expense' | 'income'; parentName: string; words: RegExp }[] = [
  { kind: 'expense', parentName: 'Ăn uống', words: /di cho|sieu thi|thuc pham|tap hoa|an sang|an trua|an toi|an tiem|nha hang|quan an|com trua|do an|cafe|ca phe|tra sua|do uong/ },
  { kind: 'expense', parentName: 'Hóa đơn', words: /dien nuoc|tien dien|\bdien\b|tien nuoc|\bnuoc\b|gas|internet|wifi|truyen hinh|tivi|dien thoai|sim|cuoc phi/ },
  { kind: 'expense', parentName: 'Nhà cửa', words: /thue nha|tien nha|noi that|gia dung|do dac|sua chua|bao duong|bao tri|giup viec|dich vu sinh hoat/ },
  { kind: 'expense', parentName: 'Di chuyển', words: /xang|gui xe|rua xe|sua xe|taxi|thue xe|xe buyt|di lai|van chuyen/ },
  { kind: 'expense', parentName: 'Mua sắm', words: /trang phuc|quan ao|thoi trang|giay dep|giay|phu kien|lam dep|my pham|spa|shopping/ },
  { kind: 'expense', parentName: 'Sức khỏe', words: /y te|thuoc|kham chua|kham benh|bao hiem|the thao|gym|tap luyen/ },
  { kind: 'expense', parentName: 'Gia đình', words: /con cai|tre em|em be|\bsua\b|do choi|tieu vat|qua tang|bieu tang|tang qua|hieu hi|cuoi xin|ma chay|tham hoi/ },
  { kind: 'expense', parentName: 'Học tập', words: /giao duc|hoc phi|hoc hanh|sach vo|phat trien ban than/ },
  { kind: 'expense', parentName: 'Giải trí', words: /vui choi|huong thu|phim anh|xem phim|ca nhac|am nhac|du lich|nghi duong|giao luu|quan he/ },
  { kind: 'expense', parentName: 'Chi khác', words: /cho vay|tra no|mua tai san|tai san|ngan hang|chuyen khoan|tra gop|quy nhom|tien ra/ },
  { kind: 'income', parentName: 'Lương', words: /thu nhap|tien cong/ },
  { kind: 'income', parentName: 'Thưởng', words: /thu lao|hoa hong/ },
  { kind: 'income', parentName: 'Thu khác', words: /kinh doanh|ban hang|hoan tien|hoan tra|tien lai|lai tiet kiem|tiet kiem|duoc cho|thu no|di vay|tien vao/ },
];

export function suggestParentName(name: string, kind: 'expense' | 'income'): string | null {
  const key = normalize(name);
  if (!key) return null;
  for (const rule of parentMappingRules) {
    if (rule.kind !== kind) continue;
    if (normalize(rule.parentName) === key) return null;
    if (rule.words.test(key)) return rule.parentName;
  }
  return null;
}

const visuals: { words: RegExp; visual: Visual }[] = [
  { words: /cafe|ca phe|tra sua|do uong/, visual: { icon: 'cafe', color: '#8B5A2B', background: '#F9EFE6' } },
  { words: /di cho|sieu thi|thuc pham|tap hoa/, visual: { icon: 'basket', color: '#D45D48', background: '#FFF0E9' } },
  { words: /an uong|an tiem|an sang|an trua|an toi|nha hang|quan an|com trua|do an/, visual: { icon: 'restaurant', color: '#E28128', background: '#FFF3E1' } },
  { words: /internet|wifi/, visual: { icon: 'wifi', color: '#2E7AD1', background: '#E8F3FF' } },
  { words: /truyen hinh|tivi/, visual: { icon: 'tv', color: '#5E6CC9', background: '#EDF0FF' } },
  { words: /dien thoai|sim|cuoc phi/, visual: { icon: 'phone-portrait', color: '#3182D9', background: '#E8F3FF' } },
  { words: /gas/, visual: { icon: 'flame', color: '#D9632B', background: '#FFF0E7' } },
  { words: /\bnuoc\b|tien nuoc/, visual: { icon: 'water', color: '#2B8AC6', background: '#E6F4FD' } },
  { words: /dien nuoc|hoa don|tien dien|\bdien\b/, visual: { icon: 'flash', color: '#D49A27', background: '#FFF7DE' } },
  { words: /phim anh|ca nhac|xem phim|am nhac/, visual: { icon: 'film', color: '#9B53B8', background: '#F6EBFA' } },
  { words: /vui choi|giai tri|huong thu/, visual: { icon: 'game-controller', color: '#8C58D3', background: '#F3EAFF' } },
  { words: /du lich|nghi duong/, visual: { icon: 'airplane', color: '#4986D4', background: '#EAF4FF' } },
  { words: /lam dep|my pham|spa/, visual: { icon: 'sparkles', color: '#C85A98', background: '#FCECF5' } },
  { words: /sua chua|bao duong|bao tri|sua xe|rua xe/, visual: { icon: 'build', color: '#698F37', background: '#EFF7E4' } },
  { words: /xang/, visual: { icon: 'speedometer', color: '#C96D24', background: '#FFF1E4' } },
  { words: /bao hiem/, visual: { icon: 'shield-checkmark', color: '#4D95A6', background: '#E8F6FA' } },
  { words: /di lai|di chuyen|taxi|thue xe|xe buyt|gui xe|van chuyen/, visual: { icon: 'car', color: '#3B8D95', background: '#E5F6F5' } },
  { words: /gia dinh|con cai|tre em|em be|\bsua\b|do choi|tieu vat/, visual: { icon: 'happy', color: '#D8758E', background: '#FFF0F5' } },
  { words: /trang phuc|quan ao|thoi trang|giay dep|giay|phu kien/, visual: { icon: 'shirt', color: '#5D77C8', background: '#EDF1FF' } },
  { words: /hieu hi|cuoi xin|ma chay|tham hoi|bieu tang|qua tang|tang qua|duoc cho/, visual: { icon: 'gift', color: '#B85BB9', background: '#F9EBFB' } },
  { words: /giao luu|quan he/, visual: { icon: 'people', color: '#4B84C4', background: '#EAF2FC' } },
  { words: /y te|suc khoe|thuoc|kham chua|kham benh/, visual: { icon: 'medkit', color: '#D75868', background: '#FFEDF0' } },
  { words: /the thao|gym|tap luyen/, visual: { icon: 'barbell', color: '#5F8C3D', background: '#EFF7E6' } },
  { words: /giao duc|hoc phi|hoc tap|hoc hanh|sach vo|phat trien ban than/, visual: { icon: 'school', color: '#4C80C7', background: '#E9F2FF' } },
  { words: /thue nha|tien nha|nha cua|noi that|gia dung|do dac|giup viec|dich vu sinh hoat/, visual: { icon: 'home', color: '#708ED2', background: '#EAF0FF' } },
  { words: /mua tai san|tai san/, visual: { icon: 'diamond', color: '#2B7BB9', background: '#E6F2FB' } },
  { words: /mua sam|shopping/, visual: { icon: 'bag-handle', color: '#CE6882', background: '#FFF0F4' } },
  { words: /ngan hang|chuyen khoan|tra gop/, visual: { icon: 'card', color: '#3B6EC2', background: '#E8F0FC' } },
  { words: /cho vay|tra no|di vay|thu no/, visual: { icon: 'swap-horizontal', color: '#A66B2C', background: '#FBF2E6' } },
  { words: /tien lai|lai tiet kiem|tiet kiem/, visual: { icon: 'trending-up', color: '#1F8A64', background: '#E4F7EF' } },
  { words: /quy nhom/, visual: { icon: 'people-circle', color: '#2D72C2', background: '#E8F2FC' } },
  { words: /luong|thu nhap|tien cong|tien vao/, visual: { icon: 'cash', color: '#27856B', background: '#E5F7F0' } },
  { words: /thuong|thu lao|hoa hong/, visual: { icon: 'trophy', color: '#C59429', background: '#FFF5DF' } },
  { words: /kinh doanh|ban hang/, visual: { icon: 'storefront', color: '#4D79B8', background: '#EAF1FC' } },
  { words: /hoan tien|hoan tra/, visual: { icon: 'return-down-back', color: '#348978', background: '#E5F6F2' } },
  { words: /tien ra|chi khac|\bkhac\b/, visual: { icon: 'wallet', color: '#607089', background: '#EEF2F7' } },
];

const fallback: Visual[] = [
  { icon: 'pricetag', color: '#596FC9', background: '#ECF0FF' },
  { icon: 'pricetag', color: '#9B64BD', background: '#F6ECFC' },
  { icon: 'pricetag', color: '#4C9C91', background: '#E8F8F4' },
  { icon: 'pricetag', color: '#CF7956', background: '#FFF0E9' },
];

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').trim();
}

export function categoryVisual(name: string, kind: 'expense' | 'income' = 'expense'): Visual {
  const key = normalize(name);
  const matched = visuals.find(row => row.words.test(key));
  if (matched) return matched.visual;
  if (kind === 'income') return { icon: 'arrow-down-circle', color: '#27856B', background: '#E5F7F0' };
  const index = Array.from(key).reduce((hash, char) => hash + char.charCodeAt(0), 0) % fallback.length;
  return fallback[index];
}

export function CategoryIcon({ name, kind = 'expense', size = 42 }: {
  name: string; kind?: 'expense' | 'income'; size?: number;
}) {
  const visual = categoryVisual(name, kind);
  return <View style={[styles.tile, {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.32),
    backgroundColor: visual.background,
    borderColor: `${visual.color}22`,
  }]}>
    <Icon name={visual.icon} size={Math.round(size * 0.5)} color={visual.color} />
  </View>;
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
});
