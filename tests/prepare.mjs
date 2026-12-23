// 실제 규칙 파일에 시험용 비밀번호만 넣어 에뮬레이터 규칙을 만든다
import { readFileSync, writeFileSync } from 'node:fs';
export const PASSWORD = 'emulator-only';
const rules = readFileSync(new URL('../database.rules.json', import.meta.url), 'utf8');
const mark = "=== '여기에-비밀번호'";
if (!rules.includes(mark)) throw new Error('database.rules.json에서 비밀번호 자리를 찾지 못했습니다.');
writeFileSync(new URL('.rules.json', import.meta.url), rules.replace(mark, `=== '${PASSWORD}'`));
