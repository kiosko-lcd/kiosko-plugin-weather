/** The words of the weather in context (today.ts, rain.ts, context-source.ts). */
import { L } from './i18n.ts';
import type { Extra, Intensity, Layer, RainKind, UvBand, Verdict } from './context.ts';

export const C = {
  today: L('Today', 'Hoy', 'Heute', '今天', '今天'),
  noData: L('No forecast yet', 'Aún sin previsión', 'Noch keine Vorhersage', '暂无预报', '尚無預報'),
  usually: L('Usually {mean} ({low} to {high})', 'Lo normal: {mean} ({low} a {high})', 'Üblich: {mean} ({low} bis {high})', '常年 {mean}（{low}–{high}）', '常年 {mean}（{low}–{high}）'),
  vsUsual: L('{delta} vs usual', '{delta} vs. lo normal', '{delta} zum Üblichen', '比常年 {delta}', '比常年 {delta}'),
  tomorrowHighLow: L('Tomorrow: high {high} · low {low}', 'Mañana: máx. {high} · mín. {low}', 'Morgen: höchst {high} · tiefst {low}', '明天：最高 {high} · 最低 {low}', '明天：最高 {high} · 最低 {low}'),
  highLow: L('High {high} · low {low}', 'Máx. {high} · mín. {low}', 'Höchst {high} · Tiefst {low}', '最高 {high} · 最低 {low}', '最高 {high} · 最低 {low}'),
  why: L('Feels like {min} to {max}', 'Sensación de {min} a {max}', 'Gefühlt {min} bis {max}', '体感 {min} 至 {max}', '體感 {min} 至 {max}'),
  whyRain: L('Feels like {min} to {max} · rain {pop}', 'Sensación de {min} a {max} · lluvia {pop}', 'Gefühlt {min} bis {max} · Regen {pop}', '体感 {min} 至 {max} · 降雨概率 {pop}', '體感 {min} 至 {max} · 降雨機率 {pop}'),
  uvUntil: L('UV {n}, {band} · until {time}', 'UV {n}, {band} · hasta las {time}', 'UV {n}, {band} · bis {time}', '紫外线 {n}，{band} · 至 {time}', '紫外線 {n}，{band} · 至 {time}'),
  uvNow: L('UV {n}, {band}', 'UV {n}, {band}', 'UV {n}, {band}', '紫外线 {n}，{band}', '紫外線 {n}，{band}'),
  uvLater: L('UV up to {n} at {time}', 'UV de hasta {n} a las {time}', 'UV bis {n} um {time}', '紫外线最高 {n}（{time}）', '紫外線最高 {n}（{time}）'),
  nextTwoHours: L('Next 2 hours', 'Próximas 2 horas', 'Nächste 2 Stunden', '未来 2 小时', '未來 2 小時'),
  inTwoHours: L('in the next two hours', 'en las próximas dos horas', 'in den nächsten zwei Stunden', '未来两小时内', '未來兩小時內'),
  from: L('from {time}', 'desde las {time}', 'ab {time}', '{time} 起', '{time} 起'),
  fromTo: L('from {from} to {to}', 'de {from} a {to}', 'von {from} bis {to}', '{from}–{to}', '{from}–{to}'),
  until: L('until about {time}', 'hasta eso de las {time}', 'bis etwa {time}', '约 {time} 停', '約 {time} 停'),
  allTwoHours: L('for the next two hours', 'durante las próximas dos horas', 'die nächsten zwei Stunden', '未来两小时持续', '未來兩小時持續'),
};

export const VERDICT: Record<Verdict, ReturnType<typeof L>> = {
  normal: L('Normal for the date', 'Normal para la fecha', 'Normal für diesen Tag', '与常年同期相当', '與常年同期相當'),
  warmer: L('{n} warmer than usual', '{n} más de lo normal', '{n} wärmer als üblich', '比常年同期高 {n}', '比常年同期高 {n}'),
  cooler: L('{n} cooler than usual', '{n} menos de lo normal', '{n} kühler als üblich', '比常年同期低 {n}', '比常年同期低 {n}'),
  'very-warm': L('Unusually warm for the date', 'Inusualmente cálido para la fecha', 'Ungewöhnlich warm für diesen Tag', '比常年同期异常偏暖', '比常年同期異常偏暖'),
  'very-cold': L('Unusually cold for the date', 'Inusualmente frío para la fecha', 'Ungewöhnlich kalt für diesen Tag', '比常年同期异常偏冷', '比常年同期異常偏冷'),
};

export const LAYER: Record<Layer, ReturnType<typeof L>> = {
  winter: L('Warm coat, hat and gloves', 'Abrigo, gorro y guantes', 'Wintermantel, Mütze und Handschuhe', '厚外套、帽子和手套', '厚外套、帽子和手套'),
  coat: L('Coat', 'Abrigo', 'Mantel', '大衣', '大衣'),
  jacket: L('Jacket', 'Chaqueta', 'Jacke', '夹克', '夾克'),
  jumper: L('Sweater', 'Jersey', 'Pullover', '毛衣', '毛衣'),
  sleeves: L('Long sleeves', 'Manga larga', 'Langarm', '长袖', '長袖'),
  tshirt: L('T-shirt', 'Manga corta', 'T-Shirt', '短袖', '短袖'),
};

/** The warmest garment, short, for small tiles. */
export const WINTER_SHORT = L('Warm coat', 'Abrigo gordo', 'Wintermantel', '厚外套', '厚外套');

export const EXTRA: Record<Extra, ReturnType<typeof L>> = {
  layers: L('layers', 'por capas', 'Zwiebellook', '分层穿', '分層穿'),
  umbrella: L('umbrella', 'paraguas', 'Regenschirm', '雨伞', '雨傘'),
  'maybe-umbrella': L('maybe an umbrella', 'quizá paraguas', 'vielleicht Regenschirm', '或许带伞', '或許帶傘'),
  sunscreen: L('sunscreen', 'crema solar', 'Sonnencreme', '防晒霜', '防曬乳'),
  sunglasses: L('sunglasses', 'gafas de sol', 'Sonnenbrille', '太阳镜', '太陽眼鏡'),
  windproof: L('windproof', 'cortavientos', 'winddicht', '防风衣', '防風外套'),
};

export const UV_BAND: Record<UvBand, ReturnType<typeof L>> = {
  low: L('low', 'bajo', 'niedrig', '低', '低量級'),
  moderate: L('moderate', 'moderado', 'mäßig', '中等', '中量級'),
  high: L('high', 'alto', 'hoch', '高', '高量級'),
  'very-high': L('very high', 'muy alto', 'sehr hoch', '很高', '過量級'),
  extreme: L('extreme', 'extremo', 'extrem', '极高', '危險級'),
};

export const RAIN: Record<RainKind, Record<Intensity, ReturnType<typeof L>>> = {
  rain: {
    light: L('Light rain', 'Lluvia débil', 'Leichter Regen', '小雨', '小雨'),
    moderate: L('Rain', 'Lluvia', 'Regen', '中雨', '中雨'),
    heavy: L('Heavy rain', 'Lluvia fuerte', 'Starker Regen', '大雨', '大雨'),
  },
  snow: {
    light: L('Light snow', 'Nieve débil', 'Leichter Schneefall', '小雪', '小雪'),
    moderate: L('Snow', 'Nieve', 'Schneefall', '中雪', '中雪'),
    heavy: L('Heavy snow', 'Nieve fuerte', 'Starker Schneefall', '大雪', '大雪'),
  },
};
export const NO_RAIN = L('No rain', 'Sin lluvia', 'Kein Regen', '无雨', '無雨');
