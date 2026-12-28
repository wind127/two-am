// Shared by the editor and the server. Eligibility is enforced server-side.
import { t } from './i18n.js'

export const rewards = [
  {
    day: 2, decor: 4,
    get name() { return t('月兔灯', 'Moon Bunny Lamp') },
    get detail() { return t('把一小块月光放在桌上。', 'A little moonlight for your desk.') },
  },
  {
    day: 3, decor: 5,
    get name() { return t('樱花树', 'Cherry Tree') },
    get detail() { return t('风一吹，窗边也会下花雨。', 'A breeze sends petals past the window.') },
  },
  {
    day: 7, decor: 6,
    get name() { return t('星轨仪', 'Star Globe') },
    get detail() { return t('让一整晚的星星在房间里转。', 'Watch the stars circle your room all night.') },
  },
]
export function canPlace(decor, days) {
  return (decor >= 0 && decor <= 3) || rewards.some((item) => item.decor === decor && days >= item.day)
}
