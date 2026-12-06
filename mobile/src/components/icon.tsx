import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

/** SF Symbols on iOS, Material Symbols on Android and web. */
const ICONS = {
  home: { ios: 'house.fill', android: 'home', web: 'home' },
  pay: { ios: 'arrow.left.arrow.right', android: 'swap_horiz', web: 'swap_horiz' },
  budgets: { ios: 'chart.pie.fill', android: 'pie_chart', web: 'pie_chart' },
  assistant: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
  more: { ios: 'ellipsis.circle', android: 'more_horiz', web: 'more_horiz' },
  card: { ios: 'creditcard.fill', android: 'credit_card', web: 'credit_card' },
  list: { ios: 'list.bullet.rectangle', android: 'receipt_long', web: 'receipt_long' },
  bell: { ios: 'bell.fill', android: 'notifications', web: 'notifications' },
  chevron: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  down: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  plus: { ios: 'plus', android: 'add', web: 'add' },
  check: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  tick: { ios: 'checkmark', android: 'check', web: 'check' },
  lock: { ios: 'lock.fill', android: 'lock', web: 'lock' },
  snow: { ios: 'snowflake', android: 'ac_unit', web: 'ac_unit' },
  logout: { ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' },
  send: { ios: 'paperplane.fill', android: 'send', web: 'send' },
  person: { ios: 'person.crop.circle.fill', android: 'account_circle', web: 'account_circle' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  flag: { ios: 'flag.fill', android: 'flag', web: 'flag' },
  shield: { ios: 'checkmark.shield.fill', android: 'verified_user', web: 'verified_user' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  repeat: { ios: 'repeat', android: 'repeat', web: 'repeat' },
  bank: { ios: 'building.columns.fill', android: 'account_balance', web: 'account_balance' },
  arrowUp: { ios: 'arrow.up.right', android: 'north_east', web: 'north_east' },
  arrowDown: { ios: 'arrow.down.left', android: 'south_west', web: 'south_west' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning', web: 'warning' },
  globe: { ios: 'globe', android: 'language', web: 'language' },
  wave: { ios: 'wave.3.right', android: 'contactless', web: 'contactless' },
  cash: { ios: 'banknote.fill', android: 'payments', web: 'payments' },
  server: { ios: 'server.rack', android: 'dns', web: 'dns' },
} as const satisfies Record<string, SymbolViewProps['name']>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color: ColorValue }) {
  return <SymbolView name={ICONS[name]} size={size} tintColor={color} />;
}
