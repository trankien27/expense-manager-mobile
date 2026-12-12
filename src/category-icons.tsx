import { StyleSheet, View } from 'react-native';
import { Icon } from './ui';
import type { IconName } from './ui';

type Visual = { icon: IconName; color: string; background: string };

export const categoryPresets: readonly { name: string; kind: 'expense' | 'income' }[] = [
  { name: 'Ăn uống', kind: 'expense' }, { name: 'Đi chợ', kind: 'expense' },
  { name: 'Điện thoại', kind: 'expense' }, { name: 'Vui chơi', kind: 'expense' },
  { name: 'Sửa chữa', kind: 'expense' }, { name: 'Con cái', kind: 'expense' },
  { name: 'Trang phục', kind: 'expense' }, { name: 'Di chuyển', kind: 'expense' },
  { name: 'Nhà cửa', kind: 'expense' }, { name: 'Điện nước', kind: 'expense' },
  { name: 'Sức khỏe', kind: 'expense' }, { name: 'Học tập', kind: 'expense' },
  { name: 'Mua sắm', kind: 'expense' }, { name: 'Quà tặng', kind: 'expense' },
  { name: 'Du lịch', kind: 'expense' }, { name: 'Thể thao', kind: 'expense' },
  { name: 'Bảo hiểm', kind: 'expense' },
  { name: 'Lương', kind: 'income' }, { name: 'Thưởng', kind: 'income' },
  { name: 'Kinh doanh', kind: 'income' }, { name: 'Hoàn tiền', kind: 'income' },
];

const visuals: { words: RegExp; visual: Visual }[] = [
  { words: /di cho|sieu thi|thuc pham|tap hoa/, visual: { icon: 'basket', color: '#D45D48', background: '#FFF0E9' } },
  { words: /an uong|ca phe|do uong|nha hang|quan an|com trua|do an/, visual: { icon: 'restaurant', color: '#E28128', background: '#FFF3E1' } },
  { words: /dien thoai|internet|wifi|sim|cuoc phi/, visual: { icon: 'phone-portrait', color: '#3182D9', background: '#E8F3FF' } },
  { words: /vui choi|giai tri|xem phim|am nhac/, visual: { icon: 'game-controller', color: '#8C58D3', background: '#F3EAFF' } },
  { words: /du lich|nghi duong/, visual: { icon: 'airplane', color: '#4986D4', background: '#EAF4FF' } },
  { words: /sua chua|bao tri|sua xe/, visual: { icon: 'build', color: '#698F37', background: '#EFF7E4' } },
  { words: /con cai|tre em|em be/, visual: { icon: 'happy', color: '#D8758E', background: '#FFF0F5' } },
  { words: /trang phuc|quan ao|thoi trang|giay dep/, visual: { icon: 'shirt', color: '#5D77C8', background: '#EDF1FF' } },
  { words: /xang|di lai|taxi|xe buyt|gui xe|van chuyen/, visual: { icon: 'car', color: '#3B8D95', background: '#E5F6F5' } },
  { words: /tien nha|nha cua|noi that|gia dung/, visual: { icon: 'home', color: '#708ED2', background: '#EAF0FF' } },
  { words: /dien nuoc|hoa don|tien dien|tien nuoc/, visual: { icon: 'flash', color: '#D49A27', background: '#FFF7DE' } },
  { words: /y te|suc khoe|thuoc|kham benh/, visual: { icon: 'medkit', color: '#D75868', background: '#FFEDF0' } },
  { words: /giao duc|hoc phi|hoc tap|sach vo/, visual: { icon: 'school', color: '#4C80C7', background: '#E9F2FF' } },
  { words: /mua sam|shopping/, visual: { icon: 'bag-handle', color: '#CE6882', background: '#FFF0F4' } },
  { words: /qua tang|tang qua/, visual: { icon: 'gift', color: '#B85BB9', background: '#F9EBFB' } },
  { words: /bao hiem/, visual: { icon: 'shield-checkmark', color: '#4D95A6', background: '#E8F6FA' } },
  { words: /the thao|gym|tap luyen/, visual: { icon: 'barbell', color: '#5F8C3D', background: '#EFF7E6' } },
  { words: /luong|thu nhap|tien cong/, visual: { icon: 'cash', color: '#27856B', background: '#E5F7F0' } },
  { words: /thuong|thu lao|hoa hong/, visual: { icon: 'trophy', color: '#C59429', background: '#FFF5DF' } },
  { words: /kinh doanh|ban hang/, visual: { icon: 'storefront', color: '#4D79B8', background: '#EAF1FC' } },
  { words: /hoan tien|hoan tra/, visual: { icon: 'return-down-back', color: '#348978', background: '#E5F6F2' } },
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
  return <View style={[styles.tile, { width: size, height: size, borderRadius: Math.round(size * 0.28), backgroundColor: visual.background }]}>
    <Icon name={visual.icon} size={Math.round(size * 0.54)} color={visual.color} />
  </View>;
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
