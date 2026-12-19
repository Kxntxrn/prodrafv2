## สรุปการเปลี่ยนแปลง (Summary)

-

## การตรวจสอบก่อนส่ง PR (Checklist)

- [ ] `npm run lint` ผ่านโดยไม่มี error
- [ ] `npm run format:check` ผ่าน
- [ ] `npm test` และ `npm run test:node` ผ่านครบทุก test
- [ ] `npm --prefix frontend run build` ผ่าน
- [ ] ไม่ได้ commit ไฟล์ความลับ (`serviceAccountKey.json`, `.env`, `.env.local`)
- [ ] หากแก้ไข `firestore.rules`, `firebase.json`, `frontend/src/lib/*`, `format.ts` หรือ `functions/*` ได้ตรวจสอบตามมาตรฐานความปลอดภัย 6 ชั้นแล้ว
