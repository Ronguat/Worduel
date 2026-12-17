// The chat's emoji picker, by category. Each string is split into emoji with Intl.Segmenter, so multi-part emoji
// (❤️, 😮‍💨, 1️⃣) stay whole.
const CATEGORIES: { name: string; icon: string; emoji: string }[] = [
  {
    name: 'Faces',
    icon: '😀',
    emoji:
      '😂🤣😅😭😤😎🤔🙃😏😬😜😱🤯🥳😈💀😀😃😄😁😆🥲😊😇🙂😉😌😍🥰😘😋😛😝🤪🤑🤗🤭🫢🤫🫡🤐🤨😐😑😶🫥😒🙄😮‍💨🤥😔😪🤤😴😷🤒🤕🤢🤮🥵🥶🥴😵😵‍💫🤠🥸🤓🧐😕🫤😟🙁😮😯😲😳🥺🥹😦😧😨😰😥😢😖😣😞😓😩😫🥱😡😠🤬👿☠️💩🤡👻👽🤖😺😹😻😼🙀😿',
  },
  {
    name: 'Hands & people',
    icon: '👍',
    emoji: '👍👎👏🙌👐🤲🤝🙏✌️🤞🫰🤟🤘👌🤌🤏👈👉👆👇☝️✋🤚🖐️🖖👋🤙💪🫶🫵✍️🤦🤷🙇🙋🙅🙆💁🧠👀👁️👅👄🫦🕺💃🧙🥷🦸🧟',
  },
  {
    name: 'Hearts',
    icon: '❤️',
    emoji: '❤️🧡💛💚💙💜🖤🤍🤎💔❤️‍🔥❤️‍🩹❣️💕💞💓💗💖💘💝💟',
  },
  {
    name: 'Animals & food',
    icon: '🐐',
    emoji:
      '🐐🐶🐱🐭🐹🐰🦊🐻🐼🐨🐯🦁🐮🐷🐸🐵🙈🙉🙊🐔🐧🐦🦆🦅🦉🐺🐴🦄🐝🐛🦋🐌🐢🐍🦖🐙🦈🐳🐬🦀🍕🍔🍟🌭🌮🍿🧂🍩🍪🎂🍰🍫🍬🍭🍎🍋🍉🍓🥑🌶️🥨🧀🥓☕🍺🍻🥂🍷🥃🍸🍹🧃',
  },
  {
    name: 'Things',
    icon: '🏆',
    emoji:
      '🔥💯🎉🎊🏆🥇🥈🥉🏅🎯🎲🧩🎮🕹️🃏♟️⚽🏀🏈⚾🎾🏐🎳⛳🎸🎤🎧📚✏️📝🔍💡⏰⌛⏳📅🔔📣💸💰💎🔑🔒🚀✈️🚗🏠🌈☀️🌙⭐🌟✨⚡💥❄️🌊🍀🌹🌻💐🪦⚰️🧨💣',
  },
  {
    name: 'Symbols',
    icon: '✅',
    emoji: '✅❌❓❗‼️⁉️💤💢💫💬💭🗯️🆗🆒🆕🆘⛔🚫⚠️♻️🔁➡️⬅️⬆️⬇️🟩🟨⬛⬜🟥🟦🟪🟧🔴🟢🟡🔵⚫⚪1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣',
  },
]

const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' })
const split = (s: string) => [...new Set([...segmenter.segment(s)].map((g) => g.segment))]

export const EMOJI_CATEGORIES = CATEGORIES.map((c) => ({ ...c, emoji: split(c.emoji) }))
