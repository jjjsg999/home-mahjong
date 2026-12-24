// Every word a player sees. Traditional Chinese comes first and is the default; English is the other choice.
export const T = {
  zh: {
    sub: 'Family Mahjong Championship', tag: '四個人，四部電話，一張枱。', name: '你的名字', open: '開枱', join: '入枱', codeIn: '輸入房號', other: 'English', needName: '請先輸入你的名字。', needCode: '房號是四個英文字母。',
    invited: c => `你獲邀加入 ${c} 枱`, joinCode: c => `加入 ${c} 枱`, none: c => `找不到 ${c} 枱。請核對房號，或自己開一張新枱。`, gone: '上次的牌局已經散了，可以開一張新枱。', full: '這張枱已經坐滿四個人。', fullTake: '這張枱已滿，不過有人斷了線。如果你是他，可以坐回原位：', takeSeat: n => `我是${n}`, kicked: '枱主把你移離了這張枱。', moved: '你已在另一個視窗打開這張枱。', connecting: '連線中…', cancel: '取消',
    code: '房號', scan: '朋友用相機掃碼，或輸入房號', share: '分享連結', copied: '已複製連結', shareText: '何家雀王大賽，三缺一，快來入枱！',
    seats: '座位', seatHint: '按真實座位排好：點一個位，就會跟它對調。', right: '下家', across: '對家', left: '上家', empty: '空位', host: '枱主', away: '暫離', remove: n => `移除${n}`, rules: '枱例', hostSets: '由枱主決定', cap: '封頂', faan: '番', flowers: '花牌', yes: '有花', no: '無花', length: '長度', r1: '一圈', r4: '四圈', clock: '出牌限時', c0: '不限時', c20: '20 秒',
    bao: '包牌', on: '有', off: '無', start: '開始', wait: n => ['', '三缺一', '二缺二', '一缺三'][n] || '等人齊', waitBack: n => `等${n}回來`, waitHost: '等枱主開始', back: '離開', fill: '用替身補滿空位（試枱用）', unfill: '移走替身', min3: '三番起糊。', callsHere: '這部電話叫牌',
    turnPhone: '請把電話打橫', tiles: '隻', roundOf: (w, n) => `${w}圈 第${n}局`, winds: ['東', '南', '西', '北'],
    yourTurn: '點一下揀牌，再點一下打出', someone: '有人考慮中', decide: n => `要不要${n}？`, short: n => `夠牌但不夠番：現有 ${n} 番，要 3 番。`,
    win: '糊', self: '自摸', pong: '碰', kong: '槓', chow: '上', pass: '過', undo: '返回', nudge: '催', hurry: '快啲啦！', nudged: '已經催咗',
    won: n => `${n}食糊`, wonSelf: n => `${n}自摸`, drawn: '流局', drawnNote: '摸完所有牌都沒有人食糊，莊家連莊。', total: '合共', capAt: n => `封頂 ${n} 番`, limit: '爆棚',
    pays: (n, x) => `${n}出銃，付 ${x}。`, payAll: x => `其餘三家各付 ${x}。`, payRob: (n, x) => `${n}被搶槓，付 ${x}。`, payBao: (n, why, x) => `包牌：${n}餵了${why}，一人付清 ${x}。`, whys: { dragons3: '第三副三元牌', winds4: '第四副風牌', kongs4: '第四槓', twelve: '第四副落地牌' },
    ready: '準備好', readyN: n => `等其他人（${n}/4）`, end: '埋單', king: '雀王', again: '再來一場', leave: '離枱', leaveSure: '真的離開？', menu: '選單', sounds: '牌聲', calls: '廣東話叫牌', callNote: '同一間房，只開一部電話叫牌就夠。', noVoice: '這部電話沒有廣東話聲音。', list: '番數表', close: '關閉', endGame: '結束牌局', endSure: '真的結束？',
    lost: n => `${n}斷了線`, lostNote: '全枱等他回來。牌局已儲存，會由停下的地方繼續。', hostEnds: '枱主可以結束牌局。', re: '重新連線中…', reNote: '你的座位和牌都保留着。', you: '你', and: '、',
    payHead: '找數', off1: '出：出銃者一人付', off2: '自：自摸，每家付', baoHead: '包牌', baoRule: '餵成對手第三副三元牌（大三元）、第四副風牌（大四喜）、第四槓（十八羅漢），或者第四副落地牌（十二張落地，不論食甚麼糊），由餵牌的人一個人付清。兩個人都要包時，最後餵牌的人包。', others: '三番起糊。截糊：同時食糊，下家先食。不計七對子、花糊和一炮多響。', limitHead: '爆棚牌，一律計封頂', old: '遊戲已更新，請重新載入。', reload: '重新載入',
    bots: ['', '替身甲', '替身乙', '替身丙'], tile: k => SAY(k),
  },
  en: {
    sub: 'Family Mahjong Championship', tag: 'Four people, four phones, one table.', name: 'Your name', open: 'Open a table', join: 'Join', codeIn: 'Table code', other: '中文', needName: 'Please enter your name first.', needCode: 'A table code is four letters.',
    invited: c => `You are invited to table ${c}`, joinCode: c => `Join table ${c}`, none: c => `There is no table ${c}. Check the code, or open a new table.`, gone: 'That game is over. You can open a new table.', full: 'This table already has four people.', fullTake: 'This table is full, but someone has dropped out. If that is you, take your seat back:', takeSeat: n => `I am ${n}`, kicked: 'The host removed you from this table.', moved: 'You opened this table in another window.', connecting: 'Connecting…', cancel: 'Cancel',
    code: 'Table code', scan: 'Friends scan this with the camera, or type the code', share: 'Share link', copied: 'Link copied', shareText: 'Family Mahjong Championship: we need one more. Join the table!',
    seats: 'Seats', seatHint: 'Match your real seats: tap a seat to swap with it.', right: 'Next', across: 'Across', left: 'Before', empty: 'Empty', host: 'Host', away: 'Away', remove: n => `Remove ${n}`, rules: 'Table rules', hostSets: 'Set by the host', cap: 'Cap', faan: 'faan', flowers: 'Flowers', yes: 'With', no: 'Without', length: 'Length', r1: 'One round', r4: 'Four rounds', clock: 'Turn clock', c0: 'No limit', c20: '20 sec',
    bao: '包牌 liability', on: 'On', off: 'Off', start: 'Start', wait: n => `Waiting for ${n} more`, waitBack: n => `Waiting for ${n}`, waitHost: 'Waiting for the host', back: 'Leave', fill: 'Fill empty seats with stand-ins (to try it out)', unfill: 'Remove the stand-ins', min3: 'You need 3 faan to win.', callsHere: 'Calls on this phone',
    turnPhone: 'Turn your phone sideways', tiles: 'left', roundOf: (w, n) => `${w} round, hand ${n}`, winds: ['East', 'South', 'West', 'North'],
    yourTurn: 'Tap a tile, then tap it again to throw', someone: 'Someone is deciding', decide: n => `Take the ${n}?`, short: n => `A complete hand, but only ${n} faan. You need 3.`,
    win: 'Win', self: 'Win', pong: 'Pong', kong: 'Kong', chow: 'Chow', pass: 'Pass', undo: 'Back', nudge: 'Nudge', hurry: 'Hurry up!', nudged: 'Nudged',
    won: n => n === 'You' ? 'You win' : `${n} wins`, wonSelf: n => n === 'You' ? 'You win by self-draw' : `${n} wins by self-draw`, drawn: 'No one won', drawnNote: 'The tiles ran out. The dealer stays.', total: 'Total', capAt: n => `capped at ${n} faan`, limit: 'limit',
    pays: (n, x) => n === 'You' ? `You threw the tile and pay ${x}.` : `${n} threw the tile and pays ${x}.`, payAll: x => `Each of the others pays ${x}.`, payRob: (n, x) => `${n === 'You' ? 'Your' : n + '’s'} kong was robbed. It costs ${x}.`, payBao: (n, why, x) => `包牌: ${n} fed the ${why}, so ${n === 'You' ? 'you pay' : n + ' pays'} all ${x}.`, whys: { dragons3: 'third dragon set', winds4: 'fourth wind set', kongs4: 'fourth kong', twelve: 'fourth exposed set' },
    ready: 'Ready', readyN: n => `Waiting (${n} of 4)`, end: 'Final scores', king: '雀王', again: 'Play again', leave: 'Leave table', leaveSure: 'Really leave?', menu: 'Menu', sounds: 'Tile sounds', calls: 'Cantonese calls', callNote: 'In one room, one phone calling is enough.', noVoice: 'This phone has no Cantonese voice.', list: 'Faan list', close: 'Close', endGame: 'End the game', endSure: 'Really end it?',
    lost: n => `${n} dropped out`, lostNote: 'The table is waiting. The hand is saved and carries on where it stopped.', hostEnds: 'The host can end the game.', re: 'Reconnecting…', reNote: 'Your seat and your tiles are safe.', you: 'You', and: ', ',
    payHead: 'What a win pays', off1: 'Off a throw, the thrower pays', off2: 'Self-draw, each pays', baoHead: '包牌 liability', baoRule: 'If you feed someone’s third dragon set, fourth wind set, fourth kong, or fourth set laid down (whatever hand wins), you alone pay for that win. If two people are liable, the last one to feed pays.', others: 'You need 3 faan to win. If two people could win on one tile, the next in turn wins. Not counted: seven pairs, flower wins and several winners on one tile.', limitHead: 'Limit hands, always worth the cap', old: 'The game was updated. Please reload.', reload: 'Reload',
    bots: ['', 'Stand-in A', 'Stand-in B', 'Stand-in C'], tile: k => k < 9 ? `${k + 1} of characters` : k < 18 ? `${k - 8} of dots` : k < 27 ? `${k - 17} of bamboo` : ['east wind', 'south wind', 'west wind', 'north wind', 'red dragon', 'green dragon', 'white dragon'][k - 27] || 'flower',
  },
};
const NUM = '一二三四五六七八九';
export const SAY = k => k < 9 ? NUM[k] + '萬' : k < 18 ? NUM[k - 9] + '筒' : k < 27 ? NUM[k - 18] + '索' : ['東', '南', '西', '北', '紅中', '發財', '白板'][k - 27] || '花';
// name of each scoring line: [English, Chinese, faan; 0 marks a limit hand]
export const F = {
  chows: ['All chows', '平糊', 1], concealed: ['Concealed hand', '門前清', 1], self: ['Self-draw', '自摸', 1], noFlower: ['No flowers', '無花', 1], flower: ['Own flower or season', '正花', 1], flowerSet: ['Full set of four flowers', '一台花', 2],
  set31: ['Red dragon', '紅中', 1], set32: ['Green dragon', '發財', 1], set33: ['White dragon', '白板', 1], seat: ['Seat wind', '門風', 1], round: ['Round wind', '圈風', 1], afterKong: ['Win after a kong', '槓上開花', 1], rob: ['Robbing the kong', '搶槓', 1], lastDraw: ['Last tile, self-draw', '海底撈月', 1], lastThrow: ['Last throw', '河底撈魚', 1],
  pongs: ['All pongs', '對對糊', 3], mixed: ['Half flush', '混一色', 3], mixedEnds: ['Ends and honours', '花么九', 4], dragons2: ['Little three dragons', '小三元', 5], winds3: ['Little four winds', '小四喜', 6], pure: ['Full flush', '清一色', 7], dragons3: ['Big three dragons', '大三元', 8],
  winds4: ['Big four winds', '大四喜', 0], honours: ['All honours', '字一色', 0], ends: ['All ones and nines', '清么九', 0], gates: ['Nine gates', '九子連環', 0], orphans: ['Thirteen orphans', '十三么', 0], hidden4: ['Four concealed pongs', '坎坎糊', 0], kongs4: ['Four kongs', '十八羅漢', 0], heaven: ['Heavenly hand', '天糊', 0], earth: ['Earthly hand', '地糊', 0],
};
