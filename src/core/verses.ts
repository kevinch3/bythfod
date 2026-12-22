import type { LanguageCode } from './types.ts';
// Lines of the winning poems read at the ceremonies, in each ceremony's
// language. All invented for Bythfod: none comes from a real eisteddfod, poet
// or poem.
export const VERSES: Record<LanguageCode, string[]> = {
  es: [
    'El viento cruza el valle con un nombre en la boca.',
    'Mi abuela guardaba el mar en un frasco de vidrio.',
    'Hay una puerta abierta donde el río se olvida.',
    'Las piedras del camino aprendieron mi idioma.',
    'Cada sauce sostiene una casa que ya no existe.',
    'Llegamos con poco, y el poco se volvió canción.',
    'La meseta escucha, la meseta no responde.',
    'En la cocina, el pan y la lengua de los viejos.',
    'Contamos las estrellas para no contar ausencias.',
    'Una lámpara encendida es también una frontera.',
    'Del otro lado del agua alguien dice mi apellido.',
    'El silbido del tren dibuja un mapa en la noche.',
    'Sembré una palabra y creció una familia.',
    'La lluvia escribe despacio sobre el techo de chapa.',
  ],
  cy: [
    'Mae’r gwynt yn cario enw dros y dyffryn.',
    'Cadwodd fy nain y môr mewn jar o wydr.',
    'Mae drws ar agor lle mae’r afon yn anghofio.',
    'Dysgodd cerrig y llwybr fy iaith.',
    'Mae pob helygen yn dal tŷ sydd wedi mynd.',
    'Daethom â fawr ddim, a’r fawr ddim yn gân.',
    'Mae’r paith yn gwrando, a’r paith yn dawel.',
    'Yn y gegin, y bara a geiriau’r hen bobl.',
    'Rydym yn cyfri’r sêr rhag cyfri’r bylchau.',
    'Mae lamp ynghyn yn ffin hefyd.',
    'Ar ochr arall y dŵr mae rhywun yn dweud fy enw.',
    'Mae chwiban y trên yn tynnu map yn y nos.',
  ],
};
