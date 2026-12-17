import { Linking, Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

export type BankApp = {
  id: string;
  bin: string;
  code: string;
  name: string;
  color: string;
  androidPackage: string;
};

export const bankApps: readonly BankApp[] = [
  { id: 'vcb', bin: '970436', code: 'VCB', name: 'Vietcombank', color: '#006B3F', androidPackage: 'com.VCB' },
  { id: 'tcb', bin: '970407', code: 'TCB', name: 'Techcombank', color: '#D71920', androidPackage: 'vn.com.techcombank.bb.app' },
  { id: 'mb', bin: '970422', code: 'MB', name: 'MB Bank', color: '#141ED2', androidPackage: 'com.mbmobile' },
  { id: 'bidv', bin: '970418', code: 'BIDV', name: 'BIDV', color: '#006B68', androidPackage: 'com.vnpay.bidv' },
  { id: 'icb', bin: '970415', code: 'CTG', name: 'VietinBank', color: '#005AA9', androidPackage: 'com.vietinbank.ipay' },
  { id: 'vba', bin: '970405', code: 'Agribank', name: 'Agribank', color: '#A31C24', androidPackage: 'com.vnpay.Agribank3g' },
  { id: 'vpb', bin: '970432', code: 'VPB', name: 'VPBank', color: '#009E49', androidPackage: 'com.vnpay.vpbankonline' },
  { id: 'acb', bin: '970416', code: 'ACB', name: 'ACB', color: '#0066B3', androidPackage: 'mobile.acb.com.vn' },
  { id: 'tpb', bin: '970423', code: 'TPB', name: 'TPBank', color: '#6E2B8B', androidPackage: 'com.tpb.mb.gprsandroid' },
  { id: 'vib', bin: '970441', code: 'VIB', name: 'VIB', color: '#0055A5', androidPackage: 'com.vib.myvib2' },
  { id: 'stb', bin: '970403', code: 'STB', name: 'Sacombank', color: '#0054A6', androidPackage: 'com.sacombank.ewallet' },
  { id: 'hdb', bin: '970437', code: 'HDB', name: 'HDBank', color: '#D71920', androidPackage: 'com.vnpay.hdbank' },
  { id: 'msb', bin: '970426', code: 'MSB', name: 'MSB', color: '#E31837', androidPackage: 'vn.com.msb.smartBanking' },
  { id: 'shb', bin: '970443', code: 'SHB', name: 'SHB', color: '#F37021', androidPackage: 'vn.shb.mbanking' },
  { id: 'ocb', bin: '970448', code: 'OCB', name: 'OCB', color: '#008446', androidPackage: 'vn.com.ocb.awe' },
  { id: 'seab', bin: '970440', code: 'SeABank', name: 'SeABank', color: '#B5121B', androidPackage: 'vn.com.seabank.mb1' },
  { id: 'lpb', bin: '970449', code: 'LPBank', name: 'LPBank', color: '#D4891C', androidPackage: 'com.lpb.lienviet24h' },
  { id: 'eib', bin: '970431', code: 'Eximbank', name: 'Eximbank', color: '#005DA6', androidPackage: 'com.vnpay.eximbank' },
  { id: 'nab', bin: '970428', code: 'Nam A', name: 'Nam A Bank', color: '#0054A6', androidPackage: 'ops.namabank.com.vn' },
  { id: 'cake', bin: '546034', code: 'CAKE', name: 'CAKE by VPBank', color: '#FF2D87', androidPackage: 'xyz.be.cake' },
  { id: 'timo', bin: '963388', code: 'Timo', name: 'Timo', color: '#58308F', androidPackage: 'io.lifestyle.plus' },
  { id: 'momo', bin: '971025', code: 'MoMo', name: 'MoMo', color: '#A50064', androidPackage: 'com.mservice.momotransfer' },
];

const extraBankBins: Record<string, string> = {
  '970405': 'Agribank',
  '970426': 'MSB',
  '970428': 'Nam A Bank',
  '970431': 'Eximbank',
  '970443': 'SHB',
  '970449': 'LPBank',
  '970454': 'BVBank',
  '970406': 'DongA Bank',
  '970438': 'BaoViet Bank',
  '970440': 'SeABank',
  '970429': 'SCB',
  '970400': 'SaigonBank',
  '970414': 'OceanBank',
  '970424': 'Shinhan Bank',
  '970458': 'UOB',
  '970462': 'Kookmin',
  '970468': 'CAKE by VPBank',
  '546034': 'CAKE by VPBank',
  '546035': 'Ubank by VPBank',
  '971005': 'Viettel Money',
  '971011': 'VNPT Money',
};

export type VietQrData = {
  raw: string;
  bin: string;
  bankName: string;
  accountNumber: string;
  recipientName: string;
  amount: string;
  note: string;
};

function parseTlv(input: string): Map<string, string> {
  const result = new Map<string, string>();
  let index = 0;
  while (index + 4 <= input.length) {
    const tag = input.slice(index, index + 2);
    const lenStr = input.slice(index + 2, index + 4);
    if (!/^\d{2}$/.test(lenStr)) break;
    const len = Number(lenStr);
    const valueStart = index + 4;
    const valueEnd = valueStart + len;
    if (valueEnd > input.length) break;
    result.set(tag, input.slice(valueStart, valueEnd));
    index = valueEnd;
  }
  return result;
}

export function bankNameByBin(bin: string): string {
  const matched = bankApps.find(item => item.bin === bin);
  if (matched) return matched.name;
  return extraBankBins[bin] ?? (bin ? `Ngân hàng (${bin})` : 'Ngân hàng');
}

function normalizeVndAmount(raw: string): string {
  const cleaned = raw.trim().replaceAll(',', '');
  if (!/^\d+(?:\.\d+)?$/.test(cleaned)) return '';
  const integerPart = cleaned.split('.')[0].replace(/^0+(?=\d)/, '');
  if (!integerPart || integerPart === '0') return '';
  return integerPart.slice(0, 15);
}

export function stripVietnameseDiacritics(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseVietQr(rawInput: string): VietQrData | null {
  const raw = rawInput.trim();
  if (!raw) return null;

  // Handle legacy MoMo internal QR format: 2|99|<phone>|<name>|<email>|0|0|<amount>|<note>
  if (raw.startsWith('2|99|')) {
    const parts = raw.split('|');
    const phone = (parts[2] ?? '').trim();
    if (!phone) return null;
    return {
      raw,
      bin: '971025',
      bankName: 'MoMo',
      accountNumber: phone,
      recipientName: (parts[3] ?? '').trim(),
      amount: normalizeVndAmount(parts[7] ?? ''),
      note: (parts[8] ?? '').trim(),
    };
  }

  // Handle VietQR deep link URL format if scanned
  if (/^https?:\/\/dl\.vietqr\.io\/pay/i.test(raw)) {
    try {
      const url = new URL(raw);
      const ba = url.searchParams.get('ba') ?? '';
      const [accountNumber = '', bin = ''] = ba.split('@');
      if (!accountNumber || !bin) return null;
      return {
        raw,
        bin,
        bankName: bankNameByBin(bin),
        accountNumber,
        recipientName: url.searchParams.get('bn') ?? '',
        amount: normalizeVndAmount(url.searchParams.get('am') ?? ''),
        note: (url.searchParams.get('tn') ?? '').trim(),
      };
    } catch {
      return null;
    }
  }

  // Standard EMVCo / VietQR TLV payload
  const root = parseTlv(raw);
  if (!root.has('00')) return null;

  const merchant38 = root.get('38');
  if (!merchant38) return null;

  const sub38 = parseTlv(merchant38);
  const beneficiary = sub38.get('01');
  if (!beneficiary) return null;

  const benTlv = parseTlv(beneficiary);
  const bin = (benTlv.get('00') ?? '').trim();
  const accountNumber = (benTlv.get('01') ?? '').trim();
  if (!bin || !accountNumber) return null;

  const amount = normalizeVndAmount(root.get('54') ?? '');
  const recipientName = (root.get('59') ?? '').trim();

  let note = '';
  const extra62 = root.get('62');
  if (extra62) {
    const sub62 = parseTlv(extra62);
    note = (sub62.get('08') ?? sub62.get('01') ?? '').trim();
  }

  return {
    raw,
    bin,
    bankName: bankNameByBin(bin),
    accountNumber,
    recipientName,
    amount,
    note,
  };
}

export function buildVietQrPayUrl(bankAppId: string, data?: VietQrData | null, overrideAmount?: string, overrideNote?: string): string {
  const params = new URLSearchParams({ app: bankAppId });
  if (data?.accountNumber && data?.bin) {
    params.set('ba', `${data.accountNumber}@${data.bin}`);
    if (data.recipientName) {
      const asciiRecipient = stripVietnameseDiacritics(data.recipientName);
      if (asciiRecipient) params.set('bn', asciiRecipient);
    }
  }
  const finalAmount = normalizeVndAmount(overrideAmount ?? data?.amount ?? '');
  if (finalAmount) params.set('am', finalAmount);
  const asciiNote = stripVietnameseDiacritics(overrideNote ?? data?.note ?? '');
  if (asciiNote) params.set('tn', asciiNote);
  return `https://dl.vietqr.io/pay?${params.toString()}`;
}

export async function openBankWithVietQr(
  bank: BankApp,
  data?: VietQrData | null,
  overrideAmount?: string,
  overrideNote?: string,
): Promise<boolean> {
  const payUrl = buildVietQrPayUrl(bank.id, data, overrideAmount, overrideNote);
  try {
    await Linking.openURL(payUrl);
    return true;
  } catch {
    if (bank.id === 'momo') {
      try {
        await Linking.openURL('momo://');
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }
}

const bankPrefKey = 'chi_tieu_preferred_bank_v1';

export async function loadPreferredBankId(): Promise<string> {
  try {
    if (Platform.OS === 'web') {
      return (typeof localStorage !== 'undefined' ? localStorage.getItem(bankPrefKey) : null) ?? 'vcb';
    }
    return (await SecureStore.getItemAsync(bankPrefKey)) ?? 'vcb';
  } catch {
    return 'vcb';
  }
}

export async function savePreferredBankId(bankId: string): Promise<void> {
  try {
    if (Platform.OS === 'web') {
      if (typeof localStorage !== 'undefined') localStorage.setItem(bankPrefKey, bankId);
      return;
    }
    await SecureStore.setItemAsync(bankPrefKey, bankId);
  } catch { /* Non-fatal preference save failure. */ }
}

export const sampleVietQrPayload =
  '00020101021238570010A00000072701270006970436011301234567890120208QRIBFTTA530370454061250005802VN62180814Ca phe an sang6304ABCD';
