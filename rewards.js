// Shared by the editor and the server. Eligibility is enforced server-side.
export const rewards = [
  { day: 2, decor: 4, name: '月兔灯', detail: '把一小块月光放在桌上。' },
  { day: 3, decor: 5, name: '樱花树', detail: '风一吹，窗边也会下花雨。' },
  { day: 7, decor: 6, name: '星轨仪', detail: '让一整晚的星星在房间里转。' },
]
export function canPlace(decor, days) {
  return (decor >= 0 && decor <= 3) || rewards.some((item) => item.decor === decor && days >= item.day)
}
