// B270, owner 01/01/2027 23:04 ("giữ lại chức năng, UI cho phép đập đi xây lại toàn bộ"): two new directions, built on the
// real screens for the owner to choose from. 'd' is kiểu D as it was; 'e' is Phím lớn (read above, press the big keys below);
// 'f' is Dòng ngày (the working day as one line of marks). The web demo (scratch, outside git) swaps this file to show the
// others. Imports nothing: the theme loads it in Node tests that cannot load react-native.
// B270-2, vòng 3 (owner 23:53 turned E and F down): 'h' is Expressive (theme/bloom.ts, components/look/bloom.tsx).
// Owner 02/01/2027 13:16 approved 'h' as Liquid Glass ít màu (the ban-cuoi demo), so every build now draws 'h'.
export type UiHuong = 'd' | 'e' | 'f' | 'h';
export const UI_HUONG = 'h' as UiHuong;
