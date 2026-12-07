// node --test 로 lib/*.ts 를 바로 돌리기 위한 해석 규칙: '@/...' 경로와 확장자 없는 import 를 .ts 로 찾습니다.
import { register } from 'node:module'

register('./resolve-ts.mjs', import.meta.url)
