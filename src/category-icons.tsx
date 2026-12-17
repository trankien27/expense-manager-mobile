import { StyleSheet, View } from 'react-native';
import { Icon } from './ui';
import type { IconName } from './ui';

type Visual = { icon: IconName; color: string; accent: string; background: string };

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
  { words: /cafe|ca phe|tra sua|do uong/, visual: { icon: 'cafe', color: '#9C5E35', accent: '#E8A878', background: '#FBF1E8' } },
  { words: /di cho|sieu thi|thuc pham|tap hoa/, visual: { icon: 'basket', color: '#D95D43', accent: '#F79D7E', background: '#FFF0EA' } },
  { words: /an uong|an tiem|an sang|an trua|an toi|nha hang|quan an|com trua|do an/, visual: { icon: 'restaurant', color: '#DF7A2E', accent: '#F7B977', background: '#FFF4E6' } },
  { words: /internet|wifi/, visual: { icon: 'wifi', color: '#467BB8', accent: '#93BCEB', background: '#EDF4FC' } },
  { words: /truyen hinh|tivi/, visual: { icon: 'tv', color: '#696EC2', accent: '#A8ACEB', background: '#F0F1FC' } },
  { words: /dien thoai|sim|cuoc phi/, visual: { icon: 'phone-portrait', color: '#4882BD', accent: '#95C1EE', background: '#EDF5FC' } },
  { words: /gas/, visual: { icon: 'flame', color: '#DC6336', accent: '#F6A17B', background: '#FFF1EA' } },
  { words: /\bnuoc\b|tien nuoc/, visual: { icon: 'water', color: '#3F8BB5', accent: '#8CC8E8', background: '#EAF5FB' } },
  { words: /dien nuoc|hoa don|tien dien|\bdien\b/, visual: { icon: 'flash', color: '#D49222', accent: '#F7CF74', background: '#FEF7E3' } },
  { words: /phim anh|ca nhac|xem phim|am nhac/, visual: { icon: 'film', color: '#9957B3', accent: '#CFA0E3', background: '#F7EEFA' } },
  { words: /vui choi|giai tri|huong thu/, visual: { icon: 'game-controller', color: '#8A5CC7', accent: '#C4A6EC', background: '#F4EEFC' } },
  { words: /du lich|nghi duong/, visual: { icon: 'airplane', color: '#4E86C4', accent: '#99C2EE', background: '#EEF5FC' } },
  { words: /lam dep|my pham|spa/, visual: { icon: 'sparkles', color: '#C95D8F', accent: '#F0A4C6', background: '#FCEEF4' } },
  { words: /sua chua|bao duong|bao tri|sua xe|rua xe/, visual: { icon: 'build', color: '#6B8E42', accent: '#B1CE88', background: '#F2F8E9' } },
  { words: /xang/, visual: { icon: 'speedometer', color: '#CC6D2E', accent: '#F2AE79', background: '#FFF2E6' } },
  { words: /bao hiem/, visual: { icon: 'shield-checkmark', color: '#488F99', accent: '#90CDD4', background: '#EBF7F8' } },
  { words: /di lai|di chuyen|taxi|thue xe|xe buyt|gui xe|van chuyen/, visual: { icon: 'car', color: '#428A8A', accent: '#8DC9C6', background: '#EAF6F5' } },
  { words: /gia dinh|con cai|tre em|em be|\bsua\b|do choi|tieu vat/, visual: { icon: 'happy', color: '#D66982', accent: '#F5A6B8', background: '#FFF0F4' } },
  { words: /trang phuc|quan ao|thoi trang|giay dep|giay|phu kien/, visual: { icon: 'shirt', color: '#6176BD', accent: '#A6B6EA', background: '#EFF2FC' } },
  { words: /hieu hi|cuoi xin|ma chay|tham hoi|bieu tang|qua tang|tang qua|duoc cho/, visual: { icon: 'gift', color: '#B85EA8', accent: '#E3A4D8', background: '#FAEEF8' } },
  { words: /giao luu|quan he/, visual: { icon: 'people', color: '#5382BA', accent: '#9CC0E8', background: '#EEF4FB' } },
  { words: /y te|suc khoe|thuoc|kham chua|kham benh/, visual: { icon: 'medkit', color: '#D45766', accent: '#F49FA9', background: '#FFEFF1' } },
  { words: /the thao|gym|tap luyen/, visual: { icon: 'barbell', color: '#5B8A49', accent: '#A2CC8F', background: '#EFF7EC' } },
  { words: /giao duc|hoc phi|hoc tap|hoc hanh|sach vo|phat trien ban than/, visual: { icon: 'school', color: '#527DBD', accent: '#9ABBE8', background: '#EEF4FC' } },
  { words: /thue nha|tien nha|nha cua|noi that|gia dung|do dac|giup viec|dich vu sinh hoat/, visual: { icon: 'home', color: '#C97A4A', accent: '#F0B68D', background: '#FDF2EA' } },
  { words: /mua tai san|tai san/, visual: { icon: 'diamond', color: '#3E7EB3', accent: '#8CC0E8', background: '#EBF4FB' } },
  { words: /mua sam|shopping/, visual: { icon: 'bag-handle', color: '#D66379', accent: '#F5A3B2', background: '#FFF0F3' } },
  { words: /ngan hang|chuyen khoan|tra gop/, visual: { icon: 'card', color: '#4B74BA', accent: '#96B5E8', background: '#EEF3FC' } },
  { words: /cho vay|tra no|di vay|thu no/, visual: { icon: 'swap-horizontal', color: '#AA6E35', accent: '#E5B27D', background: '#FBF3E9' } },
  { words: /tien lai|lai tiet kiem|tiet kiem/, visual: { icon: 'trending-up', color: '#2F8A66', accent: '#82CFAF', background: '#E9F7F1' } },
  { words: /quy nhom/, visual: { icon: 'people-circle', color: '#4678B8', accent: '#94BCE8', background: '#EDF4FC' } },
  { words: /luong|thu nhap|tien cong|tien vao/, visual: { icon: 'cash', color: '#358767', accent: '#86CCA9', background: '#EAF7F1' } },
  { words: /thuong|thu lao|hoa hong/, visual: { icon: 'trophy', color: '#CC9126', accent: '#F5CE76', background: '#FEF6E2' } },
  { words: /kinh doanh|ban hang/, visual: { icon: 'storefront', color: '#567BB3', accent: '#9EBCE8', background: '#EEF4FB' } },
  { words: /hoan tien|hoan tra/, visual: { icon: 'return-down-back', color: '#3D8A79', accent: '#8ACBB9', background: '#EAF7F4' } },
  { words: /tien ra|chi khac|\bkhac\b/, visual: { icon: 'wallet', color: '#6E7482', accent: '#B2B8C4', background: '#F2F3F6' } },
];

const fallback: Visual[] = [
  { icon: 'pricetag', color: '#D96B4B', accent: '#F5A98E', background: '#FFF1EC' },
  { icon: 'pricetag', color: '#CC9126', accent: '#F5CE76', background: '#FEF6E2' },
  { icon: 'pricetag', color: '#3D8A79', accent: '#8ACBB9', background: '#EAF7F4' },
  { icon: 'pricetag', color: '#696EC2', accent: '#A8ACEB', background: '#F0F1FC' },
];

function normalize(value: string) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/đ/g, 'd').trim();
}

export function categoryVisual(name: string, kind: 'expense' | 'income' = 'expense'): Visual {
  const key = normalize(name);
  const matched = visuals.find(row => row.words.test(key));
  if (matched) return matched.visual;
  if (kind === 'income') return { icon: 'arrow-down-circle', color: '#358767', accent: '#86CCA9', background: '#EAF7F1' };
  const index = Array.from(key).reduce((hash, char) => hash + char.charCodeAt(0), 0) % fallback.length;
  return fallback[index];
}

export function CategoryIcon({ name, kind = 'expense', size = 42 }: {
  name: string; kind?: 'expense' | 'income'; size?: number;
}) {
  const visual = categoryVisual(name, kind);
  const blobSize = Math.round(size * 0.5);
  const blobOffset = Math.round(size * 0.11);
  return <View style={[styles.tile, {
    width: size,
    height: size,
    borderRadius: Math.round(size * 0.34),
    backgroundColor: visual.background,
    borderColor: `${visual.color}28`,
  }]}>
    <View pointerEvents="none" style={[styles.duotoneBlob, {
      width: blobSize,
      height: blobSize,
      borderRadius: blobSize / 2,
      right: blobOffset,
      bottom: blobOffset,
      backgroundColor: visual.accent,
    }]} />
    <Icon name={visual.icon} size={Math.round(size * 0.52)} color={visual.color} />
  </View>;
}

const styles = StyleSheet.create({
  tile: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  duotoneBlob: {
    position: 'absolute',
    opacity: 0.34,
  },
});
