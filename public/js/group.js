// A group's own table: always the same one, found from the group's key, so nobody needs a code. The first person in opens it.
// Phones and server both work out its address here. The address is a hash, so the key itself never shows up in one.
export const SAVED_DAYS = 10; // how long a match that was put away can still be continued
export const GROUP = '@'; // stands where another table has its four letters
export const roomOf = async key => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('home-mahjong table ' + key)))].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
