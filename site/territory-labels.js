// Short names and anchors keep long or dispersed territories legible at the atlas scale.
// The full historical names remain available on selection and in the legend.
const names = {
  'austrian-empire': ['奧地利帝國', 'Austrian\nEmpire'],
  'bourbon-france': ['法蘭西王國', 'Bourbon\nFrance'],
  'brandenburg-prussia': ['布蘭登堡－普魯士', 'Brandenburg–\nPrussia'],
  'emirate-of-cordoba': ['哥多華埃米爾國', 'Emirate of\nCórdoba'],
  'first-portuguese-republic': ['葡萄牙', 'Portugal'],
  'french-fifth-republic': ['法國', 'France'],
  'french-third-republic': ['法蘭西\n第三共和國', 'French Third\nRepublic'],
  'german-confederation': ['德意志邦聯\n部分邦國', 'Selected German\nConfed. states'],
  'german-empire': ['德意志帝國', 'German\nEmpire'],
  'habsburg-monarchy': ['哈布斯堡\n君主國', 'Habsburg\nMonarchy'],
  'holy-roman-empire': ['神聖羅馬帝國\n部分邦國', 'Selected Holy\nRoman states'],
  'kingdom-of-greece': ['希臘', 'Greece'],
  'kingdom-of-italy': ['義大利', 'Italy'],
  'kingdom-of-portugal': ['葡萄牙', 'Portugal'],
  'kingdom-of-spain': ['西班牙王國', 'Spain'],
  'luxembourg': ['盧森堡', 'Luxembourg'],
  'norway': ['挪威', 'Norway'],
  'ottoman-empire': ['鄂圖曼帝國', 'Ottoman\nEmpire'],
  'polish-lithuanian-commonwealth': ['波蘭立陶宛\n聯邦', 'Polish–Lithuanian\nCommonwealth'],
  'russian-empire': ['俄羅斯帝國', 'Russian Empire'],
  'sweden': ['瑞典', 'Sweden'],
  'sweden-norway': ['瑞典－挪威\n聯合王國', 'Sweden–Norway'],
  'swiss-confederacy': ['瑞士邦聯', 'Swiss Confederacy'],
  'tsardom-of-russia': ['俄羅斯\n沙皇國', 'Tsardom\nof Russia'],
  'united-kingdom-of-the-netherlands': ['尼德蘭聯合王國', 'United Netherlands'],
  'west-germany': ['西德', 'West Germany'],
  'east-germany': ['東德', 'East Germany'],
  'yugoslavia': ['南斯拉夫', 'Yugoslavia'],
};

const anchors = {
  'roman-empire-117': [1, 45.4],
  'carolingian-empire-800': [4, 49],
  'byzantine-empire-800': [30.8, 39.8],
  'grand-principality-of-moscow-1517': [35.4, 57],
  'denmark-norway-1648': [9, 62.7],
  'sweden-1648': [15.8, 61.2],
  'polish-lithuanian-commonwealth-1648': [25, 52.5],
  'tsardom-of-russia-1648': [35, 56.5],
  'ottoman-empire': [35, 39.8],
  'russian-empire-1815': [35.5, 57.5],
  'sweden-norway-1815': [15.5, 62.3],
  'austrian-empire-1815': [18, 47.2],
  'united-kingdom': [-2.1, 52.2],
  'french-third-republic-1914': [2.2, 46.9],
  'german-empire-1914': [12.1, 52],
  'austria-hungary-1914': [18.1, 47.8],
  'russian-empire-1914': [34, 56],
  'kingdom-of-italy-1914': [12, 43],
  'denmark': [9.2, 56.2],
  'norway': [8, 61.7],
  'sweden': [15.7, 61.1],
  'kingdom-of-spain': [-3.3, 40.5],
  'yugoslavia-1989': [18.4, 44.4],
};

export function territoryLabel(properties, lang) {
  const {id, polityId, coord, name, nameZh} = properties;
  return {
    lines: (names[polityId]?.[Number(lang === 'en')] ?? (lang === 'en' ? name : nameZh || name)).split('\n'),
    anchor: anchors[id] ?? anchors[polityId] ?? coord,
  };
}
