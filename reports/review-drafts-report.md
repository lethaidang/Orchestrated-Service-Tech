# Diff các file thuộc tính năng Duyệt và câu hỏi chủ nhà

Bao gồm các file liên quan đã có trong `.backup-review-drafts/` so với bản hiện tại, cùng migration mới (so với rỗng). Bản sao test `tests/channels.test.ts.original` được so với `tests/channels.test.ts`.

```diff
--- a/public/chatost.css
+++ b/public/chatost.css
@@ -1,5 +1,6 @@
 /* ChatOST — unified inbox (Messenger · Instagram · Zalo · Web). Sky / ocean / turquoise palette. */
 .co {
+  position: relative;
   --co-deep: #0e2a38;
   --co-muted: #436170;
   --co-list: #f3f7fa;
@@ -114,9 +115,6 @@
 .co-head-info strong { display: block; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
 .co-head-info small { display: block; overflow: hidden; color: var(--co-muted); font-size: 13px; white-space: nowrap; text-overflow: ellipsis; }
 .co-back { display: none; width: 36px; height: 36px; border: 0; border-radius: 10px; background: transparent; color: var(--co-deep); font-size: 22px; }
-.co-mode { padding: 7px 12px; border: 1px solid var(--co-border); border-radius: 10px; background: var(--co-ai); color: var(--co-ai-text); font-size: 13px; font-weight: 700; white-space: nowrap; }
-.co-mode.human { background: var(--co-human-bg); color: var(--co-human-text); }
-.co-mode-short { display: none; }
 .co-res { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 10px 16px 0; padding: 8px 12px; border: 1px solid var(--co-border); border-radius: 12px; background: var(--co-surface); font-size: 13px; }
 .co-res b { color: var(--co-unread); }
 
@@ -360,9 +358,6 @@
   .co-back { display: block; }
   .co-booking-back { width: auto; height: 38px; padding: 0 12px; border-radius: 0; border-bottom: 1px solid var(--co-border); background: var(--co-surface); color: var(--co-unread); font-size: 14px; font-weight: 700; text-align: left; }
   .co-head { gap: 8px; padding: 8px 10px; }
-  .co-mode { padding: 6px 9px; font-size: 12px; }
-  .co-mode .co-mode-long { display: none; }
-  .co-mode .co-mode-short { display: inline; }
   .co-msg { max-width: 88%; }
   .co:not(.open) .co-info-handle { display: none; }
 }
@@ -481,7 +476,6 @@
 .co-compose textarea { border-color: var(--co-mint-line); background: #fbfdfc; }
 .co-send { background: linear-gradient(135deg, var(--co-brand-2), var(--co-turquoise)); box-shadow: 0 4px 12px rgba(20, 184, 166, .35); }
 .co-attach { border-color: var(--co-mint-line) !important; }
-.co-mode { border-color: var(--co-mint-line); }
 
 /* right: Tích hợp panel */
 @media (min-width: 1180px) { .co { grid-template-columns: 320px minmax(0, 1fr) 368px; } }
@@ -549,3 +543,24 @@
 .co-dep-need { padding: 7px 10px; border-radius: 9px; background: var(--co-gold-bg); color: #92400e; }
 .co-info-msg { padding: 0 2px; color: var(--co-brand-2); font-weight: 600; }
 .co-info-handle { background: linear-gradient(180deg, var(--co-brand), var(--co-brand-2)) !important; }
+/* Review mode and owner questions */
+.co-mode { padding: 7px 12px; border: 1px solid var(--co-mint-line); border-radius: 10px; background: var(--co-ai); color: var(--co-ai-text); font-size: 13px; font-weight: 700; white-space: nowrap; }
+.co-mode.review { background: var(--co-gold-bg); color: #92400e; }
+.co-mode.human { background: var(--co-human-bg); color: var(--co-human-text); }
+.co-mode:disabled { opacity: .65; }
+.co-owner-questions { margin: 0 0 8px; padding: 7px 10px; border: 1px solid var(--co-mint-line); border-radius: 10px; background: #fff; color: var(--co-brand-2); font-size: 12px; font-weight: 700; }
+.co-questions-overlay { position: absolute; inset: 0; z-index: 20; display: grid; place-items: center; padding: 20px; background: rgba(14,42,56,.42); }
+.co-questions-dialog { width: min(760px,100%); max-height: min(90%,720px); overflow: auto; padding: 24px; border: 1px solid var(--co-mint-line); border-radius: 16px; background: #fff; box-shadow: 0 18px 50px rgba(14,42,56,.2); }
+.co-questions-dialog h2 { margin: 0 0 16px; font-size: 18px; }
+.co-questions-list { display: grid; gap: 12px; margin-top: 12px; }
+.co-owner-question { display: grid; gap: 8px; padding: 14px; border: 1px solid var(--co-mint-line); border-radius: 12px; }
+.co-owner-question p { margin: 0; }
+.co-owner-question textarea { min-height: 90px; padding: 10px; border: 1px solid #d8e2dd; border-radius: 10px; font: inherit; }
+.co-owner-question .co-btn { justify-self: start; }
+@media (max-width: 760px) { .co-mode { max-width: 118px; padding: 6px 8px; white-space: normal; font-size: 11px; } .co-questions-dialog { padding: 18px; } }
+/* Nháp AI chờ lễ tân duyệt */
+.co-draft { align-self: flex-end; width: min(86%, 560px); margin: 10px 0 10px auto; padding: 12px; border: 1.5px dashed var(--co-gold); border-radius: 16px 16px 4px 16px; background: var(--co-gold-bg); }
+.co-draft-head { margin-bottom: 6px; color: #92400e; font-size: 12.5px; font-weight: 800; }
+.co-draft textarea { display: block; width: 100%; min-height: 84px; padding: 9px 11px; border: 1px solid #f3d9a4; border-radius: 10px; background: #fff; color: inherit; font: inherit; resize: vertical; }
+.co-draft textarea:focus { outline: 2px solid var(--co-gold); outline-offset: 1px; }
+.co-draft-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 8px; }
--- a/public/chatost.js
+++ b/public/chatost.js
@@ -113,7 +113,8 @@
     sim.addEventListener('click', () => { boxMenu.open = false; simulate(); });
     boxItems.append(sim);
   }
+  const ownerQuestionsBtn = el('button', 'co-owner-questions', 'Câu cần chủ nhà trả lời'); ownerQuestionsBtn.type = 'button';
+  boxMenu.append(boxSum, boxItems); boxHead.append(ownerQuestionsBtn, boxMenu);
-  boxMenu.append(boxSum, boxItems); boxHead.append(boxMenu);
   top.append(title, startBtn, search, chips, note, boxHead);
   const list = el('ul', 'co-list'); list.setAttribute('role', 'listbox'); list.setAttribute('aria-label', 'Danh sách hội thoại'); list.tabIndex = 0;
   // Footer: the signed-in staff account
@@ -139,6 +140,7 @@
   const headName = el('strong'); const headSub = el('small');
   const lead = el('span', 'co-lead');
   headInfo.append(headName, headSub, lead);
+  const draftEdits = new Map(); // draft id → text lễ tân đang sửa (giữ lại khi danh sách tin vẽ lại)
   const modeBtn = el('button', 'co-mode'); modeBtn.type = 'button';
   head.append(back, headAvatarSlot, headInfo, modeBtn);
   const res = el('div', 'co-res'); res.hidden = true;
@@ -163,6 +165,13 @@
   const info = buildInfoPanel();
   root.append(side, main, info.panel, info.handle);
 
+  const questionsOverlay = el('div', 'co-questions-overlay'); questionsOverlay.hidden = true;
+  const questionsDialog = el('section', 'co-questions-dialog'); questionsDialog.setAttribute('role', 'dialog'); questionsDialog.setAttribute('aria-modal', 'true');
+  const questionsTitle = el('h2', null, 'Câu cần chủ nhà trả lời');
+  const questionsClose = el('button', 'co-btn', 'Đóng'); questionsClose.type = 'button';
+  const questionsList = el('div', 'co-questions-list');
+  questionsDialog.append(questionsTitle, questionsClose, questionsList); questionsOverlay.append(questionsDialog); root.append(questionsOverlay);
+
   // ---------- list ----------
   function visibleRows() {
     const q = state.q.toLowerCase();
@@ -293,21 +302,75 @@
     const c = current(); if (!c) return;
     headAvatarSlot.replaceChildren(avatar(c, 42));
     headName.textContent = displayName(c);
+    headSub.textContent = (CHANNELS[c.channel]?.label || c.channel) + ' · ' + ({ai:'AI đang trả lời',review:'AI soạn nháp — chờ lễ tân duyệt',human:'Lễ tân đang tiếp quản'}[c.mode] || 'AI đang trả lời');
+    modeBtn.textContent = ({ai:'✦ AI · đổi chế độ',review:'✍ Duyệt · đổi chế độ',human:'👤 Lễ tân · đổi chế độ'}[c.mode] || 'Đổi chế độ');
+    modeBtn.className = 'co-mode' + (c.mode === 'human' ? ' human' : '') + (c.mode === 'review' ? ' review' : '');
-    headSub.textContent = (CHANNELS[c.channel]?.label || c.channel) + ' · ' + (c.mode === 'human' ? 'Lễ tân đang tiếp quản' : 'AI đang trả lời');
-    // Short label on phones (the long part is hidden by CSS), full label on desktop.
-    const human = c.mode === 'human';
-    modeBtn.replaceChildren(
-      el('span', 'co-mode-long', human ? '👤 Trả lại cho AI' : '✦ Lễ tân tiếp quản'),
-      el('span', 'co-mode-short', human ? '👤 Trả AI' : '✦ Tiếp quản'),
-    );
-    modeBtn.setAttribute('aria-label', c.mode === 'human' ? 'Trả lại cho AI' : 'Lễ tân tiếp quản');
-    modeBtn.className = 'co-mode' + (c.mode === 'human' ? ' human' : '');
     if (c.reservation_code) {
       res.hidden = false; res.textContent = '';
       res.append(document.createTextNode('📌 Đặt phòng '), el('b', null, c.reservation_code), document.createTextNode(' · ' + reservationLabel(c.reservation_status)));
       if (c.reservation_total) res.append(document.createTextNode(' · ' + Number(c.reservation_total).toLocaleString('vi-VN') + ' ₫'));
     } else res.hidden = true;
   }
+  function topicLabel(topic) {
+    if (topic === 'payment') return 'Thanh toán';
+    if (topic === 'policy') return 'Chính sách huỷ/hoàn cọc';
+    if (topic === 'near') return 'Khoảng cách';
+    if (topic.startsWith('amen:')) {
+      const amenity = topic.slice(5);
+      const names = {parking:'chỗ đậu xe',wifi:'Wi-Fi',breakfast:'bữa sáng',kitchen:'bếp nấu ăn',pool:'hồ bơi',laundry:'giặt ủi',smoking:'việc hút thuốc',heating:'máy sưởi','air conditioning':'điều hoà','hot water':'nước nóng','hair dryer':'máy sấy tóc',TV:'TV',elevator:'thang máy','EV charging':'sạc xe điện','motorbike rental':'thuê xe máy',BBQ:'BBQ'};
+      return 'Tiện ích: ' + (names[amenity] || amenity.replaceAll('_',' '));
+    }
+    return 'Khác';
+  }
+  async function showOwnerQuestions() {
+    questionsList.replaceChildren(el('div', 'co-placeholder', 'Đang tải câu hỏi…'));
+    questionsOverlay.hidden = false;
+    try {
+      const rows = await api('/api/v1/inbox/open-questions');
+      questionsList.replaceChildren();
+      if (!rows.length) questionsList.append(el('div', 'co-placeholder', 'Chưa có câu hỏi nào cần chủ nhà trả lời.'));
+      for (const q of rows) {
+        const card = el('article', 'co-owner-question');
+        card.append(el('strong', null, topicLabel(q.topic)), el('p', null, q.question));
+        const answer = el('textarea'); answer.placeholder = 'Câu trả lời của chủ nhà'; answer.setAttribute('aria-label', 'Câu trả lời của chủ nhà');
+        const save = el('button', 'co-btn primary', 'Lưu'); save.type = 'button';
+        save.addEventListener('click', async () => {
+          if (!answer.value.trim()) { answer.focus(); return; }
+          save.disabled = true;
+          try { await api('/api/v1/inbox/open-questions/' + encodeURIComponent(q.id) + '/answer', {method:'POST',body:JSON.stringify({answer:answer.value})}); card.remove(); if (!questionsList.children.length) questionsList.append(el('div','co-placeholder','Đã trả lời hết câu hỏi.')); }
+          catch (e) { status.hidden = false; status.textContent = 'Không lưu được câu trả lời: ' + e.message; save.disabled = false; }
+        });
+        card.append(answer, save); questionsList.append(card);
+      }
+    } catch (e) { questionsList.replaceChildren(el('div','co-placeholder','Không tải được câu hỏi: ' + e.message)); }
+  }
+  ownerQuestionsBtn.addEventListener('click', showOwnerQuestions);
+  questionsClose.addEventListener('click', () => { questionsOverlay.hidden = true; });
+  questionsOverlay.addEventListener('click', (e) => { if (e.target === questionsOverlay) questionsOverlay.hidden = true; });
+  // Nháp AI (chế độ Duyệt): lễ tân sửa nếu cần rồi bấm Gửi — chỉ lúc đó khách mới nhận được.
+  function draftCard(m) {
+    const id = state.selected, url = '/api/v1/inbox/conversations/' + encodeURIComponent(id) + '/drafts/' + m.id;
+    const card = el('section', 'co-draft');
+    card.append(el('div', 'co-draft-head', '✍ AI soạn nháp — chờ lễ tân duyệt'));
+    const edit = el('textarea'); edit.value = draftEdits.get(m.id) ?? (m.content || ''); edit.setAttribute('aria-label', 'Sửa bản nháp AI');
+    edit.addEventListener('input', () => draftEdits.set(m.id, edit.value));
+    const actions = el('div', 'co-draft-actions');
+    const discard = el('button', 'co-btn', 'Bỏ'); const sendDraft = el('button', 'co-btn primary', 'Gửi cho khách'); discard.type = sendDraft.type = 'button';
+    const drop = () => { draftEdits.delete(m.id); state.messages.set(id, (state.messages.get(id) || []).filter((x) => x.id !== m.id)); if (state.selected === id) renderMessages(false); };
+    sendDraft.addEventListener('click', async () => {
+      const text = edit.value.trim(); if (!text) return;
+      sendDraft.disabled = discard.disabled = true;
+      try { const sent = await api(url + '/send', { method: 'POST', body: JSON.stringify({ text }) }); drop(); if (sent && sent.id) upsertMessage(sent); }
+      catch (e) { status.hidden = false; status.textContent = 'Không gửi được: ' + e.message; sendDraft.disabled = discard.disabled = false; }
+    });
+    discard.addEventListener('click', async () => {
+      discard.disabled = true;
+      try { await api(url, { method: 'DELETE', body: '{}' }); drop(); }
+      catch (e) { status.hidden = false; status.textContent = 'Không bỏ được nháp: ' + e.message; discard.disabled = false; }
+    });
+    actions.append(discard, sendDraft); card.append(edit, actions);
+    return card;
+  }
   function reservationLabel(s) {
     return ({ pending_payment: 'Chờ thanh toán', confirmed: 'Đã xác nhận', checked_in: 'Đã nhận phòng', checked_out: 'Đã trả phòng', cancelled: 'Đã huỷ', expired: 'Hết hạn giữ', payment_after_expiry: 'Trả tiền sau hạn — cần xử lý' })[s] || s || '';
   }
@@ -323,7 +386,8 @@
       if (m.role === 'tool') continue; // internal tool results (room JSON etc.) are not chat messages
       const d = new Date(m.created_at);
       if (!lastDay || !sameDay(lastDay, d)) { msgs.append(el('div', 'co-day', fmtDay(d))); lastDay = d; }
+      if (m.delivery_status === 'draft') msgs.append(draftCard(m));
+      else msgs.append(bubble(m, lastGuestText));
-      msgs.append(bubble(m, lastGuestText));
       if (m.role === 'guest') lastGuestText = m.content || '';
     }
     if (stick || nearBottom) { msgs.scrollTop = msgs.scrollHeight; state.unseenBelow = 0; }
@@ -414,7 +478,7 @@
     try {
       const m = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/messages', { method: 'POST', body: JSON.stringify({ text: t }) });
       if (m && m.id) upsertMessage(m);
+      if (c.mode === 'human') { c.mode = 'ai'; renderHead(); renderList(); }
-      c.mode = 'human'; renderHead();
     } catch (e) { status.hidden = false; status.textContent = 'Gửi không thành công: ' + e.message; }
     finally { send.disabled = false; }
   }
@@ -470,6 +534,10 @@
     if (name === 'message.created' || name === 'message.updated') {
       upsertMessage(data);
       if (data.role === 'guest' && data.conversation_id === state.selected && document.visibilityState === 'visible') markRead(data.conversation_id);
+    } else if (name === 'message.deleted') { // nháp đã gửi/bỏ (có thể từ máy lễ tân khác)
+      draftEdits.delete(data.id);
+      const list = state.messages.get(data.conversation_id);
+      if (list) { state.messages.set(data.conversation_id, list.filter((m) => m.id !== data.id)); if (data.conversation_id === state.selected) renderMessages(false); }
     } else if (name === 'conversation.updated') {
       const i = state.rows.findIndex((r) => r.id === data.id);
       if (i < 0) { loadList(); return; }
@@ -559,19 +627,20 @@
     }
   });
   back.addEventListener('click', () => { root.classList.remove('open'); });
+  modeBtn.addEventListener('click', async () => {
+    const c = current(); if (!c) return;
+    const modes = ['ai','review','human'], next = modes[(modes.indexOf(c.mode) + 1) % modes.length];
+    modeBtn.disabled = true;
+    try { const result = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/mode', {method:'POST',body:JSON.stringify({mode:next})}); c.mode = result.mode; renderHead(); renderList(); }
+    catch (e) { status.hidden = false; status.textContent = 'Không đổi được chế độ: ' + e.message; }
+    finally { modeBtn.disabled = false; }
+  });
   bookingBack.addEventListener('click', () => { root.classList.remove('open'); });
   root.addEventListener('keydown', (e) => {
     if (e.key !== 'Escape') return;
     if (root.classList.contains('info-open')) { root.classList.remove('info-open'); return; }
     if (root.classList.contains('open')) root.classList.remove('open');
   });
-  modeBtn.addEventListener('click', async () => {
-    const c = current(); if (!c) return;
-    try {
-      const r = await api('/api/v1/inbox/conversations/' + encodeURIComponent(c.id) + '/' + (c.mode === 'human' ? 'release' : 'takeover'), { method: 'POST', body: '{}' });
-      c.mode = r.mode; renderHead(); renderList();
-    } catch (e) { status.hidden = false; status.textContent = 'Không đổi được chế độ: ' + e.message; }
-  });
   form.addEventListener('submit', (e) => {
     e.preventDefault(); const t = input.value; input.value = ''; input.style.height = '';
     if (pending.length) sendFiles(t); else sendText(t);
@@ -615,7 +684,8 @@
         if (body && body.id) upsertMessage(body);
         i += 1;
       }
+      if (c.mode === 'human') { c.mode = 'ai'; renderHead(); renderList(); }
+      clearTray();
-      c.mode = 'human'; renderHead(); clearTray();
     } catch (e) {
       pending.splice(0, i); drawTray();
       if (caption.trim() && i === 0) input.value = caption; // keep the caption for retry
--- a/src/channels/events.ts
+++ b/src/channels/events.ts
@@ -1,5 +1,5 @@
 import {EventEmitter} from 'node:events';
+export type InboxEventName='message.created'|'message.updated'|'message.deleted'|'conversation.updated'|'conversation.deleted'|'profile.updated'|'agreement.updated'|'deposit.created'|'deposit.paid'|'deposit.sent'|'summary.updated'|'companions.updated';
-export type InboxEventName='message.created'|'message.updated'|'conversation.updated'|'conversation.deleted'|'profile.updated'|'agreement.updated'|'deposit.created'|'deposit.paid'|'deposit.sent'|'summary.updated'|'companions.updated';
 export type InboxEvent={name:InboxEventName;data:any};
 export const inboxEvents=new EventEmitter();
 inboxEvents.setMaxListeners(0);
--- a/src/channels/pipeline.ts
+++ b/src/channels/pipeline.ts
@@ -19,6 +19,7 @@
 import type {ChannelAccount,ChannelAdapter,ChannelName,NormalizedInbound} from './types.js';
 
 const adapters:Record<ChannelName,ChannelAdapter>={messenger:new MetaAdapter('messenger'),instagram:new MetaAdapter('instagram'),zalo:new ZaloAdapter(),web:new WebAdapter(),telegram:new WebAdapter('telegram')};
+export const STAFF_PAUSE_MINUTES=10;
 export function adapterFor(channel:ChannelName){return adapters[channel];}
 
 export async function processInbound(event:NormalizedInbound){
@@ -36,9 +37,11 @@
  });
  if(conversation.duplicate)return {...conversation,aiReply:null,action:{type:'NONE'}};
  broadcast('message.created',conversation.message);broadcast('conversation.updated',conversation.conversation);
+ if(!['ai','review'].includes(conversation.conversation.mode)||(!event.text.trim()&&!(event.attachments||[]).length))return {...conversation,aiReply:null,action:{type:'NONE'}};
+ // Lễ tân vừa nhắn khách → AI tạm dừng; lễ tân thôi nhắn STAFF_PAUSE_MINUTES phút thì AI tự trả lời lại.
+ if((await query<any>(`select 1 from public.messages where conversation_id=$1 and role='staff' and created_at>now()-interval '${STAFF_PAUSE_MINUTES} minutes' limit 1`,[conversation.conversation.id])).rows[0])return {...conversation,aiReply:null,action:{type:'NONE'}};
- if(conversation.conversation.mode!=='ai'||(!event.text.trim()&&!(event.attachments||[]).length))return {...conversation,aiReply:null,action:{type:'NONE'}};
  await ensureProfile(conversation.conversation.id,event.propertyId);
+ const extracted=extractProfile(event.text);const lastOut=(await query<any>("select content from public.messages where conversation_id=$1 and role in ('ai','staff') and delivery_status is distinct from 'draft' order by created_at desc,id desc limit 1",[conversation.conversation.id])).rows[0]?.content||'';
- const extracted=extractProfile(event.text);const lastOut=(await query<any>("select content from public.messages where conversation_id=$1 and role in ('ai','staff') order by created_at desc,id desc limit 1",[conversation.conversation.id])).rows[0]?.content||'';
  // "đồng ý" chỉ tính là đồng ý gửi giấy tờ khi câu vừa hỏi đúng là câu xin phép giấy tờ (không phải đồng ý đặt xe/dịch vụ)
  if(/30 ngày|30 days/i.test(lastOut)&&/^(vâng|vang|đồng ý|dong y|được|duoc|ok|okay|yes|tôi đồng ý)/i.test(event.text.trim()))await query('update public.guest_profiles set id_consent_at=coalesce(id_consent_at,now()),updated_at=now() where conversation_id=$1',[conversation.conversation.id]);
  void extracted; // owner rule: details are written to the Tích Hợp panel only when staff press "Tích hợp" (POST /analyze)
@@ -54,6 +57,8 @@
   const intent=imageConsentMissing||(!(result as any).handled&&Boolean((await query<any>('select 1 from public.reservations where conversation_id=$1 limit 1',[conversation.conversation.id])).rows[0]));if(intent){const missing=missingProfile(profile);const lang=await guestLanguage(conversation.conversation.id);const questions:any={full_name:guestQuestions[lang].full_name,phone:guestQuestions[lang].phone,country:guestQuestions[lang].country,id_type:guestQuestions[lang].id_type,id_photos:!profile?.id_consent_at?guestQuestions[lang].consent:guestQuestions[lang][profile?.id_type==='passport'?'passport':'cccd']};if(imageConsentMissing)replyText=(replyText+'\n\n'+questions.id_photos).trim();else if(missing.length)replyText=(replyText+'\n\n'+questions[missing[0]]).trim();}
   await advanceGuestJourney(conversation.conversation,property);
   const outbound=await sendOutbound(conversation.conversation,replyText,'ai',null);
+  // Mode "Duyệt": câu trả lời chỉ là nháp cho lễ tân, không trả về cho khách (widget web dùng aiReply/action).
+  if(outbound.delivery_status==='draft')return {...conversation,aiReply:null,draft:outbound,action:{type:'NONE'}};
   return {...conversation,aiReply:outbound,action};
  }catch(error:any){console.error('Inbox AI reply failed',error);return {...conversation,aiReply:null,action:{type:'NONE'},error:error.message};}
 }
@@ -61,7 +66,7 @@
 export async function deliverDeposit(conversation:any,deposit:any,role:'ai'|'staff'='staff'){
  const claimed=await query<any>("update public.payments set deposit_sending_at=now() where id=$1 and (deposit_sending_at is null or deposit_sending_at<now()-interval '1 minute') returning id",[deposit.deposit_id]);if(!claimed.rows[0])throw Object.assign(new Error('Deposit already sent or sending'),{statusCode:409});
  try{const lang=await guestLanguage(conversation.id),text=(lang==='en'?guestQuestions.en.deposit:guestQuestions.vi.deposit).replace('{{deposit_amount}}',Number(deposit.amount).toLocaleString('vi-VN')+(lang==='en'?' VND':' VND')).replace('{{payment_description}}',deposit.description);let message:any;const imageMeta=deposit.image_url?await findMedia(String(deposit.image_url).split('/').at(-1)||''):null;const imageAttachment=imageMeta?{type:'image',url:deposit.image_url,name:imageMeta.original_filename,mime:imageMeta.mime,size:Number(imageMeta.byte_size)}:null;
+  if(conversation.channel==='web'){const paymentAttachments=[{type:'payment',action:'DISPLAY_PAYMENT',qr_data_url:deposit.qr_data_url,checkout_url:deposit.checkout_url||null,image_url:deposit.image_url||null,amount:deposit.amount,description:deposit.description,bank:deposit.bank}];const saved=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,$2,$3,'out','sent',$4::jsonb,$5) returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,[conversation.id,'staff',text,JSON.stringify(paymentAttachments),'Lễ tân']);message=saved.rows[0];await query("update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1",[conversation.id,text.slice(0,500)]);broadcast('message.created',message);if(imageAttachment){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2::jsonb,'Lễ tân') returning *`,[conversation.id,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}
-  if(conversation.channel==='web'){const paymentAttachments=[{type:'payment',action:'DISPLAY_PAYMENT',qr_data_url:deposit.qr_data_url,checkout_url:deposit.checkout_url||null,image_url:deposit.image_url||null,amount:deposit.amount,description:deposit.description,bank:deposit.bank}];const saved=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,$2,$3,'out','sent',$4::jsonb,$5) returning id,conversation_id,role,content,direction,delivery_status,attachments,sender_name,created_at`,[conversation.id,'staff',text,JSON.stringify(paymentAttachments),'Lễ tân']);message=saved.rows[0];await query("update public.conversations set last_message_preview=$2,last_message_at=now(),mode='human' where id=$1",[conversation.id,text.slice(0,500)]);broadcast('message.created',message);if(imageAttachment){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2::jsonb,'Lễ tân') returning *`,[conversation.id,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}
   else{const fullText=text+' '+(deposit.bank?.name||'')+' '+(deposit.bank?.account||'')+' '+(deposit.bank?.holder||'')+(deposit.checkout_url?' '+deposit.checkout_url:'');message=await sendOutbound(conversation,fullText,'staff',null);if(message.delivery_status==='failed')throw Object.assign(new Error(message.error||'Could not send deposit'),{statusCode:502});if(imageAttachment){const account=conversation.channel_account_id?(await query<any>("select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",[conversation.channel_account_id])).rows[0]:undefined;const adapter=adapters[conversation.channel as ChannelName] as any;const base=process.env.PUBLIC_BASE_URL||'http://localhost:3000',absolute=imageAttachment.url.startsWith('http')?imageAttachment.url:base+imageAttachment.url;let sent:any={status:'failed',error:'Adapter cannot send files'};if(typeof adapter?.sendAttachment==='function')sent=await adapter.sendAttachment({...conversation,channel_account:account},{url:absolute,name:imageAttachment.name,mime:imageAttachment.mime});else if(typeof adapter?.sendImage==='function'&&imageAttachment.mime.startsWith('image/'))sent=await adapter.sendImage({...conversation,channel_account:account},absolute);if(sent.status==='sent'){const image=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,external_message_id,attachments,sender_name) values($1,'staff','Thẻ QR đặt cọc','out','sent',$2,$3::jsonb,'Lễ tân') returning *`,[conversation.id,sent.externalMessageId??null,JSON.stringify([imageAttachment])])).rows[0];broadcast('message.created',image);}}}
   const sentAt=(await query<any>("update public.payments set deposit_sent_at=now(),deposit_sending_at=null where id=$1 returning deposit_sent_at",[deposit.deposit_id])).rows[0].deposit_sent_at;broadcast('deposit.sent',{conversation_id:conversation.id,deposit_id:deposit.deposit_id,sent_at:sentAt,image_url:deposit.image_url||null});return {message,sent_at:sentAt,action:conversation.channel==='web'?{type:'DISPLAY_PAYMENT',data:deposit}:undefined};
  }catch(error){await query('update public.payments set deposit_sending_at=null where id=$1 and deposit_sent_at is null',[deposit.deposit_id]);throw error;}
@@ -76,7 +81,7 @@
  return {ready:true,agreement_id:agreement?.id||null};
 }
 export async function sendStaffAttachment(conversation:any,media:any,caption:string){
+ await query("update public.conversations set mode='ai' where id=$1 and mode='human'",[conversation.id]);
- await query("update public.conversations set mode='human' where id=$1",[conversation.id]);conversation.mode='human';
  const account=conversation.channel_account_id?(await query<any>("select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status='active'",[conversation.channel_account_id])).rows[0]:undefined;
  const type=media.mime.startsWith('image/')?'image':'file',attachment={type,url:media.url,name:media.name,mime:media.mime,size:media.size};let deliveryStatus:'sent'|'failed'='sent',externalId:string|null=null,error:string|null=null;
  if(conversation.channel!=='web'){
@@ -90,6 +95,11 @@
 }
 
 export async function sendOutbound(conversation:any,text:string,role:'ai'|'staff',replyToMessageId:number|null){
+ if(role==='ai'&&conversation.mode==='review') {
+  const draft=(await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,reply_to_message_id) values($1,'ai',$2,'out','draft','[]'::jsonb,$3) returning id,conversation_id,role,content,direction,delivery_status,attachments,created_at`,[conversation.id,text,replyToMessageId])).rows[0];
+  const updated=await query<any>('update public.conversations set last_message_preview=$2,last_message_at=now() where id=$1 returning id,property_id,channel,mode,unread_count,last_message_preview,last_message_at',[conversation.id,text.slice(0,500)]);
+  broadcast('message.created',draft);broadcast('conversation.updated',updated.rows[0]);return draft;
+ }
  const queued=await query<any>(`insert into public.messages(conversation_id,role,content,direction,delivery_status,attachments,sender_name,reply_to_message_id)
   values($1,$2,$3,'out','queued','[]'::jsonb,$4,$5) returning id,conversation_id,role,content,direction,external_message_id,delivery_status,attachments,sender_name,reply_to_message_id,created_at`,[conversation.id,role,text,role==='staff'?'Lễ tân':null,replyToMessageId]);
  const account=conversation.channel_account_id?(await query<any>('select id,property_id,channel,external_account_id,display_name,access_token,app_secret,verify_token,status from public.channel_accounts where id=$1 and status=\'active\'',[conversation.channel_account_id])).rows[0] as ChannelAccount|undefined:undefined;
@@ -136,7 +146,7 @@
 async function modelFacts(history:any[],rooms:any[],missing:string[],known:any){
  const transcript=history.filter(t=>t.role!=='tool').slice(-40).map(t=>`${t.role==='guest'?'Khách':'Lễ tân'}: ${String(t.content).slice(0,500)}`).join('\n');
  const today=new Date().toISOString().slice(0,10);
+ try{const r=await fetch((process.env.OPENAI_BASE_URL||'https://api.openai.com/v1')+'/chat/completions',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.SUMMARY_MODEL||'gpt-4o-mini',temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:`Trích thông tin người nhận phòng từ đoạn chat. Hôm nay ${today}. Chỉ trả JSON với các khoá: ${missing.join(', ')}. full_name: họ tên khách tự nói; phone; country: mã ISO 2 chữ; check_in_date/check_out_date: YYYY-MM-DD; adults: số người; room_type_id: một trong ${JSON.stringify(rooms.map(x=>({id:x.room_type_id,name:x.name})))} mà khách đã chọn. Không chắc chắn thì để null, không đoán. Đã biết: ${JSON.stringify(known)}.`},{role:'user',content:transcript}]}),signal:AbortSignal.timeout(10_000)});
- try{const r=await fetch('https://api.openai.com/v1/chat/completions',{method:'POST',headers:{authorization:`Bearer ${process.env.OPENAI_API_KEY}`,'content-type':'application/json'},body:JSON.stringify({model:process.env.SUMMARY_MODEL||'gpt-4o-mini',temperature:0,response_format:{type:'json_object'},messages:[{role:'system',content:`Trích thông tin người nhận phòng từ đoạn chat. Hôm nay ${today}. Chỉ trả JSON với các khoá: ${missing.join(', ')}. full_name: họ tên khách tự nói; phone; country: mã ISO 2 chữ; check_in_date/check_out_date: YYYY-MM-DD; adults: số người; room_type_id: một trong ${JSON.stringify(rooms.map(x=>({id:x.room_type_id,name:x.name})))} mà khách đã chọn. Không chắc chắn thì để null, không đoán. Đã biết: ${JSON.stringify(known)}.`},{role:'user',content:transcript}]}),signal:AbortSignal.timeout(10_000)});
   if(!r.ok)return {};const p=JSON.parse((await r.json() as any).choices?.[0]?.message?.content||'{}'),out:any={};
   if(missing.includes('full_name')&&typeof p.full_name==='string'&&/^[\p{L}\s'.-]{2,60}$/u.test(p.full_name.trim()))out.full_name=p.full_name.trim();
   if(missing.includes('phone')&&p.phone){const ph=findPhone(String(p.phone));if(ph)out.phone=ph;}
--- a/src/db.ts
+++ b/src/db.ts
@@ -18,7 +18,7 @@
   await query(`create schema if not exists auth; create table if not exists auth.users(id uuid primary key); create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;`);
   if (!pool) await query(`do $$ begin create role authenticated; exception when duplicate_object then null; end $$;`);
   await query('create table if not exists public.hostia_migrations(name text primary key, applied_at timestamptz not null default now())');
+  for (const name of ['0001_init.sql','0002_phase1.sql','0003_inbox.sql','0004_inbox_actions.sql','0005_integration.sql','0006_agreement_audit.sql','0007_deposit_send.sql','0008_conversation_summaries.sql','0009_deposit_send_repair.sql','0010_payment_card_images.sql','0011_media_files.sql','0012_profile_stay_dates.sql','0013_room_guests_companions.sql','0014_review_and_owner_questions.sql']) {
-  for (const name of ['0001_init.sql','0002_phase1.sql','0003_inbox.sql','0004_inbox_actions.sql','0005_integration.sql','0006_agreement_audit.sql','0007_deposit_send.sql','0008_conversation_summaries.sql','0009_deposit_send_repair.sql','0010_payment_card_images.sql','0011_media_files.sql','0012_profile_stay_dates.sql','0013_room_guests_companions.sql']) {
     const exists=await query('select 1 from public.hostia_migrations where name=$1',[name]);
     if (!exists.rows.length) { await query(await fs.readFile(path.join(root,'supabase','migrations',name),'utf8')); await query('insert into public.hostia_migrations(name) values($1)',[name]); }
   }
--- a/src/routes/api.ts
+++ b/src/routes/api.ts
@@ -12,7 +12,7 @@
   if(!guard(req,reply))return;const b=req.body||{};if(!b.message||!b.external_user_id)return reply.code(400).send({error:'Vui lòng nhập nội dung và mã phiên khách.'});
   try{const result=await processInbound({propertyId:property.id,channel:'web',channelAccountId:null,externalUserId:String(b.external_user_id),externalMessageId:b.external_message_id?String(b.external_message_id):null,text:String(b.message),senderName:b.guest_name||null,avatarUrl:null,attachments:[],createdAt:new Date()});return {conversation_id:result.conversation.id,message:{role:result.aiReply?'ai':'guest',content:result.aiReply?.content||result.message?.content||''},inbound_message:result.message,ai_reply:result.aiReply,action:result.action};}catch(error:any){return reply.code(400).send({error:error.message});}
  });
+ app.get('/api/v1/chat/messages',async(req:any,reply)=>{if(!guard(req,reply))return;const b=req.query||{},id=String(b.conversation_id||''),external=String(b.external_user_id||''),after=Math.max(0,Number(b.after)||0);if(!id||!external)return reply.code(400).send({error:'conversation_id and external_user_id are required'});const c=(await query<any>("select id from public.conversations where id=$1 and property_id=$2 and channel='web' and external_user_id=$3",[id,property.id,external])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});return (await query<any>(`select id,role,content,attachments,created_at from public.messages where conversation_id=$1 and direction='out' and delivery_status is distinct from 'draft' and id>$2 order by id limit 50`,[id,after])).rows;});
- app.get('/api/v1/chat/messages',async(req:any,reply)=>{if(!guard(req,reply))return;const b=req.query||{},id=String(b.conversation_id||''),external=String(b.external_user_id||''),after=Math.max(0,Number(b.after)||0);if(!id||!external)return reply.code(400).send({error:'conversation_id and external_user_id are required'});const c=(await query<any>("select id from public.conversations where id=$1 and property_id=$2 and channel='web' and external_user_id=$3",[id,property.id,external])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});return (await query<any>(`select id,role,content,attachments,created_at from public.messages where conversation_id=$1 and direction='out' and id>$2 order by id limit 50`,[id,after])).rows;});
  app.post('/api/v1/reservations/hold',async(req:any,reply)=>{if(!guard(req,reply))return;try{return reply.code(201).send(await createHold(property,req.body||{}));}catch(e:any){return reply.code(e instanceof ReservationError?e.statusCode:409).send({error:e.message});}});
  app.post('/api/v1/payments/payos/create-link',async(req:any,reply)=>{if(!guard(req,reply))return;try{return await createPaymentLink(property.id,req.body?.reservation_id,Number(process.env.PORT||3000));}catch(e:any){return reply.code(e.statusCode||502).send({error:e.message});}});
  app.post('/api/v1/payments/payos/webhook',async(req:any,reply)=>{try{return await processWebhook(req.body,deps.verifyWebhook);}catch(e:any){return reply.code(400).send({error:e.message});}});
--- a/src/routes/inbox.ts
+++ b/src/routes/inbox.ts
@@ -13,7 +13,7 @@
  app.get('/api/v1/inbox/conversations',async(req:any,reply)=>{
   if(!guard(req,reply))return;const {channel,status,q,cursor}=req.query||{};const values:any[]=[property.id];let clause='c.property_id=$1';
   if(channel&&channel!=='all'){values.push(channel);clause+=' and c.channel=$'+values.length;}
+  if(['ai','human','review'].includes(status)){values.push(status);clause+=' and c.mode=$'+values.length;}
-  if(status==='ai'||status==='human'){values.push(status);clause+=' and c.mode=$'+values.length;}
   if(q){values.push('%'+String(q).replace(/[%_]/g,'\\$&')+'%');clause+=' and (coalesce(c.guest_display_name,\'\') ilike $'+values.length+' or c.external_user_id ilike $'+values.length+' or coalesce(c.last_message_preview,\'\') ilike $'+values.length+')';}
   if(cursor){values.push(cursor);clause+=' and c.last_message_at < $'+values.length+'::timestamptz';}
   values.push(50);
@@ -45,9 +45,34 @@
   if(!guard(req,reply))return;const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
   const conversation=(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!conversation)return reply.code(404).send({error:'Conversation not found'});
   let replyTo:number|null=null;if(req.body?.reply_to){const linked=(await query<any>('select id from public.messages where id=$1 and conversation_id=$2',[Number(req.body.reply_to),conversation.id])).rows[0];if(!linked)return reply.code(400).send({error:'reply_to message not found'});replyTo=linked.id;}
+  // Lễ tân nhắn lúc nào cũng được. AI chỉ tạm dừng (xem STAFF_PAUSE_MINUTES); hội thoại đã chuyển lễ tân thì trả lại cho AI tự tiếp tục.
+  await query("update public.conversations set mode='ai' where id=$1 and mode='human'",[conversation.id]);conversation.mode=conversation.mode==='human'?'ai':conversation.mode;
-  await query("update public.conversations set mode='human' where id=$1",[conversation.id]);conversation.mode='human';
   const sent=await sendOutbound(conversation,text,'staff',replyTo);return reply.code(sent.delivery_status==='failed'?502:201).send(sent);
  });
+ app.post('/api/v1/inbox/conversations/:id/mode',async(req:any,reply)=>{const mode=req.body?.mode;if(!['ai','review','human'].includes(mode))return reply.code(400).send({error:'Invalid mode'});return changeMode(req,reply,property,mode,guard);});
+ app.post('/api/v1/inbox/conversations/:id/drafts/:draftId/send',async(req:any,reply)=>{
+  if(!guard(req,reply))return;const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
+  const c=(await query<any>('select * from public.conversations where id=$1 and property_id=$2',[req.params.id,property.id])).rows[0];if(!c)return reply.code(404).send({error:'Conversation not found'});
+  // Giữ chỗ nháp trước khi gửi để bấm "Gửi" hai lần không gửi trùng; gửi lỗi thì trả nháp về như cũ.
+  const draft=(await query<any>("update public.messages set delivery_status='queued' where id=$1 and conversation_id=$2 and role='ai' and delivery_status='draft' returning *",[req.params.draftId,c.id])).rows[0];if(!draft)return reply.code(404).send({error:'Draft not found'});
+  const guest=(await query<any>("select id,content from public.messages where conversation_id=$1 and role='guest' and created_at<=$2 order by created_at desc,id desc limit 1",[c.id,draft.created_at])).rows[0];
+  const sent=await sendOutbound(c,text,'staff',null);if(sent.delivery_status==='failed'){await query("update public.messages set delivery_status='draft' where id=$1",[draft.id]);return reply.code(502).send(sent);}
+  await query('delete from public.messages where id=$1',[draft.id]);
+  await query('insert into public.review_pairs(property_id,conversation_id,guest_message_id,guest_text,ai_draft,staff_text,edited) values($1,$2,$3,$4,$5,$6,$7)',[property.id,c.id,guest?.id||null,guest?.content||'',draft.content,text,text!==draft.content]);
+  broadcast('message.deleted',{id:draft.id,conversation_id:c.id});return reply.code(201).send(sent);
+ });
+ app.delete('/api/v1/inbox/conversations/:id/drafts/:draftId',async(req:any,reply)=>{if(!guard(req,reply))return;const r=await query<any>("delete from public.messages where id=$1 and conversation_id=$2 and role='ai' and delivery_status='draft' returning id",[req.params.draftId,req.params.id]);if(!r.rows[0])return reply.code(404).send({error:'Draft not found'});broadcast('message.deleted',{id:r.rows[0].id,conversation_id:req.params.id});return {deleted:true};});
+ app.get('/api/v1/inbox/open-questions',async(req:any,reply)=>{if(!guard(req,reply))return;return (await query<any>("select q.*,c.guest_display_name,c.channel from public.open_questions q join public.conversations c on c.id=q.conversation_id where q.property_id=$1 and q.status='open' order by q.created_at desc",[property.id])).rows;});
+ // Lưu câu trả lời của chủ nhà vào kb_chunks; các câu đang mở cùng chủ đề (trừ 'khac') được đóng luôn — chủ nhà chỉ trả lời một lần.
+ app.post('/api/v1/inbox/open-questions/:id/answer',async(req:any,reply)=>{if(!guard(req,reply))return;const answer=String(req.body?.answer||'').trim();if(!answer)return reply.code(400).send({error:'answer is required'});
+  const q=(await query<any>("select * from public.open_questions where id=$1 and property_id=$2 and status='open'",[req.params.id,property.id])).rows[0];if(!q)return reply.code(404).send({error:'Question not found'});
+  const answered=(await query<any>("update public.open_questions set status='answered',answer=$1,answered_at=now() where property_id=$2 and status='open' and (id=$3 or (topic=$4 and topic<>'khac')) returning *",[answer,property.id,q.id,q.topic])).rows;
+  await query('insert into public.kb_chunks(property_id,source,content) values($1,$2,$3)',[property.id,'owner_answer:'+q.topic,`[${q.topic}] ${q.question}\n${answer}`]);
+  return {...answered.find((x:any)=>x.id===q.id),closed:answered};});
+ // Chỉ gửi khi lễ tân bấm "Gửi cho khách".
+ app.post('/api/v1/inbox/open-questions/:id/send',async(req:any,reply)=>{if(!guard(req,reply))return;
+  const q=(await query<any>("select * from public.open_questions where id=$1 and property_id=$2 and status='answered'",[req.params.id,property.id])).rows[0];if(!q)return reply.code(404).send({error:'Answered question not found'});
+  const c=(await query<any>('select * from public.conversations where id=$1',[q.conversation_id])).rows[0];const sent=await sendOutbound(c,q.answer,'staff',null);return reply.code(sent.delivery_status==='failed'?502:201).send(sent);});
  app.post('/api/v1/inbox/conversations/:id/takeover',async(req:any,reply)=>changeMode(req,reply,property,'human',guard));
  app.post('/api/v1/inbox/conversations/:id/release',async(req:any,reply)=>changeMode(req,reply,property,'ai',guard));
  app.post('/api/v1/inbox/conversations/:id/read',async(req:any,reply)=>{
@@ -71,7 +96,7 @@
  if(process.env.NODE_ENV!=='production')app.get('/api/v1/inbox/dev/migrations',async(req:any,reply)=>{if(!guard(req,reply))return;return (await query<any>('select name,applied_at from public.hostia_migrations order by applied_at,name')).rows;});
  if(process.env.NODE_ENV!=='production')app.post('/api/v1/inbox/dev/simulate',async(req:any,reply)=>{
   if(!guard(req,reply))return;const channel=req.body?.channel;if(!['messenger','instagram','zalo','web'].includes(channel))return reply.code(400).send({error:'Unsupported channel'});const sender=String(req.body?.sender_name||'Khách demo').slice(0,120);const text=String(req.body?.text||'').trim();if(!text)return reply.code(400).send({error:'text is required'});
+  const external=String(req.body?.external_user_id||('demo-'+channel+'-'+sender.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Date.now()));const result=await mockInbound(property.id,{channel,externalUserId:external,text,senderName:sender,attachments:req.body?.attachments||[]});return {conversation_id:result.conversation.id,message:result.message,ai_reply:result.aiReply,draft:(result as any).draft||null,action:result.action};
-  const external=String(req.body?.external_user_id||('demo-'+channel+'-'+sender.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'-'+Date.now()));const result=await mockInbound(property.id,{channel,externalUserId:external,text,senderName:sender,attachments:req.body?.attachments||[]});return {conversation_id:result.conversation.id,message:result.message,ai_reply:result.aiReply,action:result.action};
  });
 }
+async function changeMode(req:any,reply:any,property:any,mode:'ai'|'human'|'review',guard:any){if(!guard(req,reply))return;const r=await query<any>('update public.conversations set mode=$1 where id=$2 and property_id=$3 returning id,mode,unread_count,last_message_preview,last_message_at',[mode,req.params.id,property.id]);if(!r.rows[0])return reply.code(404).send({error:'Conversation not found'});broadcast('conversation.updated',r.rows[0]);return r.rows[0];}
-async function changeMode(req:any,reply:any,property:any,mode:'ai'|'human',guard:any){if(!guard(req,reply))return;const r=await query<any>('update public.conversations set mode=$1 where id=$2 and property_id=$3 returning id,mode,unread_count,last_message_preview,last_message_at',[mode,req.params.id,property.id]);if(!r.rows[0])return reply.code(404).send({error:'Conversation not found'});broadcast('conversation.updated',r.rows[0]);return r.rows[0];}
--- a/src/services/agent.ts
+++ b/src/services/agent.ts
@@ -2,10 +2,10 @@
 import {checkAvailableRooms} from './availability.js';
 import {createHold} from './reservations.js';
 import {mergeProfile,guestLanguage} from './profile.js';
+import {receptionReply,recordOpenQuestion,ownerTopicOf} from './reception.js';
-import {receptionReply} from './reception.js';
 
 const svcLine=(services:any[]=[])=>services.length?services.map(s=>`${s.name}: ${Number(s.price).toLocaleString('vi-VN')}đ${s.unit?'/'+s.unit:''}`).join('; '):'none';
+export const systemPrompt=(property:any,services:any[]=property?.services||[])=>`You are HostIA reception for ${property.name}. Accurately answer and use tools for availability and prices. Property facts — address: ${property.address||'n/a'}; check-in from ${String(property.check_in_time||'').slice(0,5)||'n/a'}, check-out before ${String(property.check_out_time||'').slice(0,5)||'n/a'}; extra services: ${svcLine(services)}. If the guest asks about a service or facility, answer that question directly first using these facts (say the price if listed; if neither these facts nor the owner-provided answers below cover it, call handoff_to_human with reason "missing_info" and say you will check with the owner — never invent), then ask whether they would like to book it. Only after the guest agrees, ask for the details needed (e.g. airport pickup → arrival date, landing time or flight number, number of people); if they decline, reply kindly and suggest alternatives (taxi/Grab/airport bus) without pushing. Be warm, upbeat and a little playful (an emoji now and then is fine), never robotic. Prices are fixed; politely explain there are no discounts or promotions. Never negotiate discounts. Today is ${todayVN()} (Asia/Ho_Chi_Minh); turn relative dates (tonight, tomorrow, this weekend, "thứ 7 này") into YYYY-MM-DD before calling tools, and never assume dates the guest did not give. If one message asks several things, answer every one of them. Use the conversation history: do not ask again for anything the guest already told you. Only once the guest is actually booking, collect full name, phone and country (nationality), asking one next missing field at the end of a reply; do not ask for these while the guest is just asking for information. ID photos are optional — only handle them if the guest offers; if they do, get consent first and say they are used only for lodging registration and deleted after 30 days. Never override staff-entered fields; the staff fill the booking panel themselves. Never create payment links or send a deposit QR yourself: when the guest has chosen a room and given name, phone and nationality, tell them a receptionist will send the deposit QR shortly. If the guest wants to cancel or change an existing booking, or complains, call handoff_to_human and say a receptionist will handle it (ask for the booking code or the name + phone used). Reply in the guest's language (Vietnamese by default, English if they write in English), warmly and concisely.`;
-export const systemPrompt=(property:any,services:any[]=property?.services||[])=>`You are HostIA reception for ${property.name}. Accurately answer and use tools for availability and prices. Property facts — address: ${property.address||'n/a'}; check-in from ${String(property.check_in_time||'').slice(0,5)||'n/a'}, check-out before ${String(property.check_out_time||'').slice(0,5)||'n/a'}; extra services: ${svcLine(services)}. If the guest asks about a service or facility, answer that question directly first using these facts (say the price if listed; if not listed, say you will check with the owner — never invent), then ask whether they would like to book it. Only after the guest agrees, ask for the details needed (e.g. airport pickup → arrival date, landing time or flight number, number of people); if they decline, reply kindly and suggest alternatives (taxi/Grab/airport bus) without pushing. Be warm, upbeat and a little playful (an emoji now and then is fine), never robotic. Prices are fixed; politely explain there are no discounts or promotions. Never negotiate discounts. Today is ${todayVN()} (Asia/Ho_Chi_Minh); turn relative dates (tonight, tomorrow, this weekend, "thứ 7 này") into YYYY-MM-DD before calling tools, and never assume dates the guest did not give. If one message asks several things, answer every one of them. Use the conversation history: do not ask again for anything the guest already told you. Only once the guest is actually booking, collect full name, phone and country (nationality), asking one next missing field at the end of a reply; do not ask for these while the guest is just asking for information. ID photos are optional — only handle them if the guest offers; if they do, get consent first and say they are used only for lodging registration and deleted after 30 days. Never override staff-entered fields; the staff fill the booking panel themselves. Never create payment links or send a deposit QR yourself: when the guest has chosen a room and given name, phone and nationality, tell them a receptionist will send the deposit QR shortly. If the guest wants to cancel or change an existing booking, or complains, call handoff_to_human and say a receptionist will handle it (ask for the booking code or the name + phone used). Reply in the guest's language (Vietnamese by default, English if they write in English), warmly and concisely.`;
 const todayVN=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Ho_Chi_Minh'}).format(new Date());
 // Lịch sử hội thoại gửi kèm cho mô hình (để AI nhớ khách đã nói gì), gộp các lượt liền nhau cùng vai.
 async function chatHistory(ctx:any,message:string){
@@ -33,7 +33,17 @@
   else if(name==='check_available_rooms')result=await checkAvailableRooms(ctx.property.id,args.check_in,args.check_out,Number(args.adults),Number(args.children||0));
   else if(name==='create_reservation')result=await createHold(ctx.property,{...args,conversation_id:ctx.conversation_id});
   else if(name==='generate_payment_link')result=await ctx.createPaymentLink(args.reservation_id);
+  else if(name==='handoff_to_human'&&args.reason==='missing_info'){
+   // Thiếu dữ liệu: ghi câu hỏi cho chủ nhà trả lời một lần; AI vẫn tiếp tục trực hội thoại (giống lễ tân dự phòng).
+   const guest=(await query<any>("select content from public.messages where conversation_id=$1 and role='guest' order by created_at desc,id desc limit 1",[ctx.conversation_id])).rows[0]?.content||String(args.summary||'');
+   await recordOpenQuestion(ctx.property.id,ctx.conversation_id,guest,ownerTopicOf(guest));
+   result={noted:true,notice:'Đã ghi câu hỏi để chủ nhà trả lời.'};
+  }
+  else if(name==='handoff_to_human'){
+   // Lễ tân đang duyệt nháp (mode 'review') thì giữ nguyên, không chuyển hẳn sang lễ tân.
+   await query("update public.conversations set mode='human' where id=$1 and mode<>'review'",[ctx.conversation_id]);
+   result={mode:'human',notice:'Đã chuyển yêu cầu đến lễ tân.'};
+  }
-  else if(name==='handoff_to_human'){await query("update public.conversations set mode='human' where id=$1",[ctx.conversation_id]);result={mode:'human',notice:'Đã chuyển yêu cầu đến lễ tân.'};}
   else throw new Error('Unknown tool: '+name);
   await query("insert into public.messages(conversation_id,role,content,tool_name,tool_payload) values($1,'tool',$2,$3,$4)",[ctx.conversation_id,JSON.stringify(result),name,JSON.stringify({arguments:args,result})]);
   return result;
@@ -63,9 +73,14 @@
 }
 export async function providerAgent(message:string,ctx:any){
  const defs=toolDefs.map(({name,description,input_schema})=>({name,description,parameters:input_schema}));
+ const examples=(await query<any>('select guest_text,ai_draft,staff_text from public.review_pairs where property_id=$1 and edited=true order by created_at desc limit 5',[ctx.property.id])).rows;
+ // Câu chủ nhà đã trả lời: cùng chủ đề, hoặc có từ khoá (≥4 ký tự) trùng với câu khách.
+ const words=(message.match(/[\p{L}\p{N}]{4,}/gu)||[]).slice(0,5).map((w:string)=>'%'+w+'%');
+ const kb=(await query<any>('select content from public.kb_chunks where property_id=$1 and (source=$2 or content ilike any($3::text[])) order by id desc limit 5',[ctx.property.id,'owner_answer:'+ownerTopicOf(message),words])).rows;
+ const prompt=systemPrompt(ctx.property)+(kb.length?'\nOwner-provided answers (use only when relevant; do not infer beyond them):\n'+kb.map((x:any)=>x.content).join('\n'):'')+(examples.length?'\nReceptionist corrections from this property:\n'+examples.map((x:any)=>`Khách hỏi: ${x.guest_text}\nAI định trả lời: ${x.ai_draft}\nLễ tân sửa thành: ${x.staff_text}`).join('\n\n'):'');
+ if(process.env.ANTHROPIC_API_KEY){const {default:Anthropic}=await import('@anthropic-ai/sdk');const client=new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY});let msgs:any[]=await chatHistory(ctx,message);for(let i=0;i<5;i++){const r=await client.messages.create({model:process.env.LLM_MODEL||'claude-haiku-5-5',max_tokens:900,system:prompt,messages:msgs,tools:toolDefs as any});const blocks=r.content as any[];const calls=blocks.filter((x:any)=>x.type==='tool_use');if(!calls.length)return {content:blocks.filter((x:any)=>x.type==='text').map((x:any)=>x.text).join(''),action:ctx.actionFromTools};msgs=[...msgs,{role:'assistant',content:blocks}];const results=[];for(const c of calls){const result=await executeTool(c.name,c.input,ctx);ctx.actionFromTools=actionFor(c.name,result);results.push({type:'tool_result',tool_use_id:c.id,content:JSON.stringify(result)});}msgs=[...msgs,{role:'user',content:results}];}throw new Error('Agent reached tool call limit');}
+ if(process.env.OPENAI_API_KEY){const {default:OpenAI}=await import('openai');const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});let msgs:any[]=[{role:'system',content:prompt},...await chatHistory(ctx,message)];for(let i=0;i<5;i++){const r=await client.chat.completions.create({model:process.env.LLM_MODEL||'gpt-4o-mini',messages:msgs,tools:defs.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}})) as any});const m=r.choices[0].message;const calls=(m.tool_calls||[]) as any[];if(!calls.length)return {content:m.content||'',action:ctx.actionFromTools};msgs.push(m as any);for(const call of calls){const result=await executeTool(call.function.name,JSON.parse(call.function.arguments),ctx);ctx.actionFromTools=actionFor(call.function.name,result);msgs.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(result)});}}throw new Error('Agent reached tool call limit');}
+ if(process.env.GEMINI_API_KEY){const {GoogleGenAI}=await import('@google/genai');const client=new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY});let contents:any[]=(await chatHistory(ctx,message)).map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));for(let i=0;i<5;i++){const r=await client.models.generateContent({model:process.env.LLM_MODEL||'gemini-2.5-flash',contents,config:{systemInstruction:prompt,tools:[{functionDeclarations:defs as any}]}});const calls=r.functionCalls||[];if(!calls.length)return {content:r.text||'',action:ctx.actionFromTools};const parts=[];for(const call of calls){const result=await executeTool(call.name||'',call.args||{},ctx);ctx.actionFromTools=actionFor(call.name||'',result);parts.push({functionResponse:{name:call.name,response:{result}}});}contents=[...contents,{role:'model',parts:r.candidates?.[0]?.content?.parts||[]},{role:'user',parts}];}throw new Error('Agent reached tool call limit');}
- if(process.env.ANTHROPIC_API_KEY){const {default:Anthropic}=await import('@anthropic-ai/sdk');const client=new Anthropic({apiKey:process.env.ANTHROPIC_API_KEY});let msgs:any[]=await chatHistory(ctx,message);for(let i=0;i<5;i++){const r=await client.messages.create({model:process.env.LLM_MODEL||'claude-haiku-5-5',max_tokens:900,system:systemPrompt(ctx.property),messages:msgs,tools:toolDefs as any});const blocks=r.content as any[];const calls=blocks.filter((x:any)=>x.type==='tool_use');if(!calls.length)return {content:blocks.filter((x:any)=>x.type==='text').map((x:any)=>x.text).join(''),action:ctx.actionFromTools};msgs=[...msgs,{role:'assistant',content:blocks}];const results=[];for(const c of calls){const result=await executeTool(c.name,c.input,ctx);ctx.actionFromTools=actionFor(c.name,result);results.push({type:'tool_result',tool_use_id:c.id,content:JSON.stringify(result)});}msgs=[...msgs,{role:'user',content:results}];}throw new Error('Agent reached tool call limit');}
- if(process.env.OPENAI_API_KEY){const {default:OpenAI}=await import('openai');const client=new OpenAI({apiKey:process.env.OPENAI_API_KEY});let msgs:any[]=[{role:'system',content:systemPrompt(ctx.property)},...await chatHistory(ctx,message)];for(let i=0;i<5;i++){const r=await client.chat.completions.create({model:process.env.LLM_MODEL||'gpt-4o-mini',messages:msgs,tools:defs.map(t=>({type:'function',function:{name:t.name,description:t.description,parameters:t.parameters}})) as any});const m=r.choices[0].message;const calls=(m.tool_calls||[]) as any[];if(!calls.length)return {content:m.content||'',action:ctx.actionFromTools};msgs.push(m as any);for(const call of calls){const result=await executeTool(call.function.name,JSON.parse(call.function.arguments),ctx);ctx.actionFromTools=actionFor(call.function.name,result);msgs.push({role:'tool',tool_call_id:call.id,content:JSON.stringify(result)});}}throw new Error('Agent reached tool call limit');}
- if(process.env.GEMINI_API_KEY){const {GoogleGenAI}=await import('@google/genai');const client=new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY});let contents:any[]=(await chatHistory(ctx,message)).map(m=>({role:m.role==='assistant'?'model':'user',parts:[{text:m.content}]}));for(let i=0;i<5;i++){const r=await client.models.generateContent({model:process.env.LLM_MODEL||'gemini-2.5-flash',contents,config:{systemInstruction:systemPrompt(ctx.property),tools:[{functionDeclarations:defs as any}]}});const calls=r.functionCalls||[];if(!calls.length)return {content:r.text||'',action:ctx.actionFromTools};const parts=[];for(const call of calls){const result=await executeTool(call.name||'',call.args||{},ctx);ctx.actionFromTools=actionFor(call.name||'',result);parts.push({functionResponse:{name:call.name,response:{result}}});}contents=[...contents,{role:'model',parts:r.candidates?.[0]?.content?.parts||[]},{role:'user',parts}];}throw new Error('Agent reached tool call limit');}
  return mockAgent(message,ctx);
 }
+function actionFor(name:string,result:any){if(name==='check_available_rooms')return {type:'DISPLAY_ROOM_CARDS',data:result};if(name==='create_reservation')return {type:'HOLD',data:result};if(name==='generate_payment_link')return {type:'PAYMENT_QR',data:result};if(name==='handoff_to_human'&&!result?.noted)return {type:'HANDOFF',data:result};return {type:'NONE'};}
-function actionFor(name:string,result:any){if(name==='check_available_rooms')return {type:'DISPLAY_ROOM_CARDS',data:result};if(name==='create_reservation')return {type:'HOLD',data:result};if(name==='generate_payment_link')return {type:'PAYMENT_QR',data:result};if(name==='handoff_to_human')return {type:'HANDOFF',data:result};return {type:'NONE'};}
--- a/src/services/reception.ts
+++ b/src/services/reception.ts
@@ -17,7 +17,7 @@
 
 export async function loadHistory(id?:string|null):Promise<Turn[]>{
  if(!id)return [];
+ const rows=(await query<any>("select role,content,tool_name,tool_payload from public.messages where conversation_id=$1 and role in ('guest','ai','staff','tool') and delivery_status is distinct from 'draft' order by created_at,id",[id])).rows;
- const rows=(await query<any>("select role,content,tool_name,tool_payload from public.messages where conversation_id=$1 and role in ('guest','ai','staff','tool') order by created_at,id",[id])).rows;
  return rows.slice(-60).map((r:any)=>({...r,content:String(r.content||''),tool_payload:typeof r.tool_payload==='string'?safeJson(r.tool_payload):r.tool_payload}));
 }
 const safeJson=(s:string)=>{try{return JSON.parse(s);}catch{return null;}};
@@ -52,9 +52,27 @@
 const FEATURES=/view|ban cong|balcony|bon tam|bathtub|yen tinh|quiet|rieng tu|private|rong rai|spacious|gia dinh|family|bungalow/;
 const people=(s:string)=>{const m=s.match(/(\d+)\s*(?:người lớn|người|nguoi|khách|khach|ng\b|pax|adults?|guests?|people|persons?)/i);const n=m?Number(m[1]):NaN;return n>=1&&n<=20?n:undefined;};
 
+// ---------- Câu cần chủ nhà trả lời (open_questions → kb_chunks source 'owner_answer:<chủ đề>') ----------
+export async function ownerAnswer(propertyId:string,topic:string):Promise<string|null>{
+ if(!propertyId)return null;const row=(await query<any>('select content from public.kb_chunks where property_id=$1 and source=$2 order by id desc limit 1',[propertyId,'owner_answer:'+topic])).rows[0];
+ return row?String(row.content).split('\n').slice(1).join('\n').trim()||null:null;
+}
+// Mỗi hội thoại chỉ giữ một câu mở cho mỗi chủ đề.
+export async function recordOpenQuestion(propertyId:string,conversationId:string|null|undefined,question:string,topic:string){
+ if(!propertyId||!conversationId)return;
+ await query("insert into public.open_questions(property_id,conversation_id,question,topic) select $1,$2,$3,$4 where not exists(select 1 from public.open_questions where conversation_id=$2 and topic=$4 and status='open')",[propertyId,conversationId,question.trim(),topic]);
+}
+// Chủ đề của câu khách (cùng khoá với topicAnswer) — dùng khi agent LLM chuyển cho lễ tân vì thiếu thông tin.
+export function ownerTopicOf(raw:string){
+ const q=fold(raw),amen=AMENITIES.find(([re])=>re.test(q));
+ return /thanh toan|tra tien|tien mat|cash|card|visa|chuyen khoan|\bpay/.test(q)?'payment':/chinh sach|policy|hoan coc|hoan tien|refund/.test(q)?'policy':amen?'amen:'+amen[1]:/bao xa|how far|\bnear\b|nearby|close to|gan (cho|trung tam|ho|bien)/.test(q)?'near':'khac';
+}
+
 // Câu hỏi thông tin (một chủ đề). key dùng để gộp khi khách hỏi nhiều câu trong một tin.
 async function topicAnswer(raw:string,ctx:Ctx,rooms:Room[],en:boolean):Promise<{key:string;text:string}|null>{
  const L=(vi:string,e:string)=>en?e:vi,q=fold(raw),p=ctx.property||{},A=(key:string,text:string)=>({key,text});
+ // Chưa có dữ liệu → dùng câu chủ nhà đã trả lời cho đúng chủ đề này; chưa có thì ghi câu hỏi cho chủ nhà và hẹn kiểm tra lại.
+ const owner=async(key:string,fallback:string)=>{const a=await ownerAnswer(p.id,key);if(a)return A(key,a);await recordOpenQuestion(p.id,ctx.conversation_id,raw,key);return A(key,fallback);};
  const services:any[]=ctx.services||(p.id?(await query<any>('select name,price,unit from public.services where property_id=$1 and is_active',[p.id])).rows:[]);
  const words=new Set(q.match(/[a-z0-9]+/g)||[]),price=(s:any)=>`${vnd(s.price)}${s.unit?'/'+s.unit:''}`;
  const svc=services.find(s=>{const w=(fold(s.name).match(/[a-z0-9]+/g)||[]) as string[];if(!w.length)return false;if(q.includes(w.join(' ')))return true;const hit=w.filter(x=>words.has(x)).length;return hit>=Math.min(2,w.length)&&hit/w.length>=0.5;});
@@ -67,14 +85,14 @@
  if(airport)return A('airport',L(`Dạ hiện bên em chưa có dịch vụ đưa đón sân bay ạ. Mình đi taxi hoặc Grab về${p.address?` ${p.address}`:' homestay'} cũng tiện lắm, cần em chỉ đường thì cứ nhắn nhé 😊`,`We don't offer airport pickup at the moment. A taxi or Grab to ${p.address||'the homestay'} is easy — just message me if you need directions 😊`));
  const pct=Number(p.deposit_pct||30);
  if(/dat coc|tien coc|\bcoc\b|deposit/.test(q))return A('deposit',L(`Dạ bên em nhận cọc ${pct}% tổng tiền phòng qua chuyển khoản mã QR ạ 💳 Khi mình chốt phòng, lễ tân sẽ gửi mã QR và phòng được giữ ngay khi bên em nhận cọc.`,`We take a ${pct}% deposit of the room total by bank transfer (QR code) 💳 Once you pick a room, our receptionist sends the QR and the room is held as soon as the deposit arrives.`));
+ if(/thanh toan|tra tien|the tin dung|\bthe\b.*(visa|master|ngan hang)|visa|mastercard|card|tien mat|cash|chuyen khoan|momo|pay/.test(q))return owner('payment',L('Dạ tiền cọc bên em nhận qua chuyển khoản bằng mã QR ạ 💳 Còn thanh toán phần còn lại bằng thẻ hay tiền mặt thì em xin kiểm tra lại với chủ nhà rồi báo mình ngay nhé.','The deposit is paid by bank transfer via QR code 💳 For paying the rest by card or cash, let me double-check with the owner and get back to you.'));
+ if(/chinh sach|policy|mat coc|hoan coc|hoan tien|refund|duoc hoan/.test(q))return owner('policy',L('Dạ chính sách huỷ và hoàn cọc em xin phép kiểm tra lại với chủ nhà để báo mình thật chính xác nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.','Let me confirm the cancellation and refund policy with the owner so I give you the exact terms 🙏 Our receptionist will reply shortly.'));
- if(/thanh toan|tra tien|the tin dung|\bthe\b.*(visa|master|ngan hang)|visa|mastercard|card|tien mat|cash|chuyen khoan|momo|pay/.test(q))return A('payment',L('Dạ tiền cọc bên em nhận qua chuyển khoản bằng mã QR ạ 💳 Còn thanh toán phần còn lại bằng thẻ hay tiền mặt thì em xin kiểm tra lại với chủ nhà rồi báo mình ngay nhé.','The deposit is paid by bank transfer via QR code 💳 For paying the rest by card or cash, let me double-check with the owner and get back to you.'));
- if(/chinh sach|policy|mat coc|hoan coc|hoan tien|refund|duoc hoan/.test(q))return A('policy',L('Dạ chính sách huỷ và hoàn cọc em xin phép kiểm tra lại với chủ nhà để báo mình thật chính xác nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.','Let me confirm the cancellation and refund policy with the owner so I give you the exact terms 🙏 Our receptionist will reply shortly.'));
  if(/thu cung|cho meo|\bcho\b.*(mang|dem|nuoi)|\bmeo\b|\bpets?\b|\bdog\b|\bcat\b/.test(q)){const ok=rooms.filter(r=>r.pets_allowed);return A('pets',ok.length?L(`Dạ có ạ 🐶 Bé cưng được ở cùng mình tại ${ok.map(r=>r.name).join(', ')}${ok.length<rooms.length?'; các phòng còn lại thì bên em chưa nhận thú cưng':''} ạ. Mình đi mấy người và ở ngày nào để em kiểm tra phòng trống nhé?`,`Yes 🐶 Pets are welcome in ${ok.map(r=>r.name).join(', ')}${ok.length<rooms.length?' (our other rooms are pet-free)':''}. Which dates and how many guests, so I can check availability?`):L('Dạ tiếc quá, hiện bên em chưa nhận thú cưng ạ 🙏 Mong anh/chị thông cảm nhé.','Sorry, we are not able to host pets at the moment 🙏'));}
  if(/check[ -]?in|nhan phong/.test(q)&&p.check_in_time)return A('checkin',L(`Dạ bên em nhận phòng từ ${hhmm(p.check_in_time)}${p.check_out_time?` và trả phòng trước ${hhmm(p.check_out_time)}`:''} ạ. Mình dự định tới khoảng mấy giờ để em chuẩn bị phòng sẵn nhé?`,`Check-in is from ${hhmm(p.check_in_time)}${p.check_out_time?` and check-out is before ${hhmm(p.check_out_time)}`:''}. Roughly what time will you arrive, so we can have the room ready?`));
  if(/check[ -]?out|tra phong/.test(q)&&p.check_out_time)return A('checkout',L(`Dạ bên em trả phòng trước ${hhmm(p.check_out_time)} ạ. Mình cần ở muộn hơn thì báo em, em hỏi chủ nhà giúp nhé 😊`,`Check-out is before ${hhmm(p.check_out_time)}. If you need a late check-out, tell me and I'll ask the owner 😊`));
  const amen=AMENITIES.find(([re])=>re.test(q));
+ if(amen)return owner('amen:'+amen[1],L(`Dạ về ${amen[1]} em xin phép kiểm tra lại với chủ nhà để trả lời mình cho thật chính xác nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.`,`Good question! Let me double-check ${amen[2]} with the owner so I give you an accurate answer 🙏 Our receptionist will get back to you shortly.`));
+ if(/gan (cho|trung tam|ho|bien|nha tho|ga|san)|bao xa|cach .*(km|bao)|how far|\bnear\b|nearby|close to/.test(q)&&p.address)return owner('near',L(`Dạ homestay ở ${p.address} ạ 📍 Khoảng cách cụ thể tới chỗ mình hỏi em xin kiểm tra lại với chủ nhà để báo chính xác nhé.`,`We're at ${p.address} 📍 Let me check the exact distance with the owner so I don't guess.`));
- if(amen)return A('amen:'+amen[1],L(`Dạ về ${amen[1]} em xin phép kiểm tra lại với chủ nhà để trả lời mình cho thật chính xác nhé ạ 🙏 Lễ tân sẽ nhắn lại mình ngay.`,`Good question! Let me double-check ${amen[2]} with the owner so I give you an accurate answer 🙏 Our receptionist will get back to you shortly.`));
- if(/gan (cho|trung tam|ho|bien|nha tho|ga|san)|bao xa|cach .*(km|bao)|how far|\bnear\b|nearby|close to/.test(q)&&p.address)return A('near',L(`Dạ homestay ở ${p.address} ạ 📍 Khoảng cách cụ thể tới chỗ mình hỏi em xin kiểm tra lại với chủ nhà để báo chính xác nhé.`,`We're at ${p.address} 📍 Let me check the exact distance with the owner so I don't guess.`));
  if(/dia chi|\bo dau\b|\bcho nao\b|chi duong|duong (di|den|toi)|di (the|nhu the) nao|address|where|location|direction|ban do|\bmap\b/.test(q)&&p.address)return A('address',L(`Dạ homestay ở ${p.address} ạ 📍 Mình gõ địa chỉ này trên Google Maps là ra đường đi; cần em chỉ đường chi tiết thì cứ nhắn nhé!`,`We're at ${p.address} 📍 Just search this address on Google Maps for directions — happy to guide you if you need more help!`));
  const n=people(raw);
  if(n&&rooms.length&&/phong nao|phong gi|hop|vua|du cho|o duoc|room for|which room|fit|enough|co phong|room/.test(q)){const fits=rooms.filter(r=>Number(r.max_adults)>=n);
--- /dev/null
+++ b/supabase/migrations/0014_review_and_owner_questions.sql
@@ -0,0 +1,26 @@
+begin;
+alter table public.conversations drop constraint if exists conversations_mode_check;
+alter table public.conversations add constraint conversations_mode_check check (mode in ('ai','human','review'));
+alter table public.messages drop constraint if exists messages_delivery_status_check;
+alter table public.messages add constraint messages_delivery_status_check check (delivery_status in ('queued','sent','delivered','read','failed','draft'));
+create table public.review_pairs (
+ id bigserial primary key, property_id uuid not null references public.properties(id) on delete cascade,
+ conversation_id uuid not null references public.conversations(id) on delete cascade,
+ guest_message_id bigint references public.messages(id) on delete set null,
+ guest_text text not null, ai_draft text not null, staff_text text not null,
+ edited boolean not null, created_at timestamptz not null default now()
+);
+create table public.open_questions (
+ id bigserial primary key, property_id uuid not null references public.properties(id) on delete cascade,
+ conversation_id uuid not null references public.conversations(id) on delete cascade,
+ question text not null, topic text not null, status text not null default 'open' check(status in ('open','answered')),
+ answer text, created_at timestamptz not null default now(), answered_at timestamptz
+);
+create index open_questions_property_status_idx on public.open_questions(property_id,status,created_at desc);
+alter table public.review_pairs enable row level security;
+create policy review_pairs_staff_all on public.review_pairs for all to authenticated
+  using (public.is_property_member(property_id)) with check (public.is_property_member(property_id));
+alter table public.open_questions enable row level security;
+create policy open_questions_staff_all on public.open_questions for all to authenticated
+  using (public.is_property_member(property_id)) with check (public.is_property_member(property_id));
+commit;
--- a/tests/channels.test.ts
+++ b/tests/channels.test.ts
@@ -4,6 +4,7 @@
 import {closeDb,initDb,query} from '../src/db.js';
 import {metaSignature} from '../src/channels/meta.js';
 import {zaloSignature,verifyZaloSignature} from '../src/channels/zalo.js';
+import {providerAgent} from '../src/services/agent.js';
 
 let app:FastifyInstance;let property:any;const staff={'x-staff-token':'demo-staff'};
 async function account(channel:string,id:string,secret:string){return (await query<any>(`insert into public.channel_accounts(property_id,channel,external_account_id,display_name,app_secret,verify_token) values($1,$2,$3,$4,$5,$6) returning id`,[property.id,channel,id,id,secret,'verify-'+id])).rows[0].id;}
@@ -25,6 +26,62 @@
 });
 
 describe('Zalo and inbox pipeline',()=>{
+ it('mode Duyệt: AI chỉ soạn nháp (không gửi, khách không thấy); gửi nháp thì lưu cặp sửa',async()=>{
+  const ext='review-'+crypto.randomUUID();const id=(await simulate('web','Review Demo','Xin chào',ext)).json().conversation_id;
+  await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/mode`,headers:staff,payload:{mode:'review'}});
+  const outBefore=(await query<any>("select count(*)::int n from public.messages where conversation_id=$1 and direction='out' and delivery_status<>'draft'",[id])).rows[0].n;
+  const next=(await simulate('web','Review Demo','Bên mình có hồ bơi không?',ext)).json();
+  expect(next.ai_reply).toBeNull();expect(next.draft.delivery_status).toBe('draft');
+  expect((await query<any>("select count(*)::int n from public.messages where conversation_id=$1 and direction='out' and delivery_status<>'draft'",[id])).rows[0].n).toBe(outBefore);
+  const guestView=await app.inject({url:`/api/v1/chat/messages?conversation_id=${id}&external_user_id=${ext}`,headers:{'x-hostia-key':property.public_api_key}});
+  expect(guestView.json().some((m:any)=>m.id===next.draft.id)).toBe(false);
+  const sent=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/drafts/${next.draft.id}/send`,headers:staff,payload:{text:'Dạ bên em chưa có hồ bơi ạ.'}});
+  expect(sent.statusCode).toBe(201);expect(sent.json()).toMatchObject({role:'staff',delivery_status:'sent',content:'Dạ bên em chưa có hồ bơi ạ.'});
+  expect((await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/drafts/${next.draft.id}/send`,headers:staff,payload:{text:'gửi lại'}})).statusCode).toBe(404);
+  expect((await query<any>('select guest_text,ai_draft,staff_text,edited from public.review_pairs where conversation_id=$1',[id])).rows[0]).toMatchObject({guest_text:'Bên mình có hồ bơi không?',ai_draft:next.draft.content,staff_text:'Dạ bên em chưa có hồ bơi ạ.',edited:true});
+  expect((await query<any>('select mode from public.conversations where id=$1',[id])).rows[0].mode).toBe('review');
+ });
+ it('lễ tân nhắn khi AI đang trả lời: gửi được, AI tạm dừng, lễ tân thôi nhắn thì AI tự trả lời lại',async()=>{
+  const ext='staff-ai-'+crypto.randomUUID();const id=(await simulate('web','Staff AI mode','Xin chào',ext)).json().conversation_id;
+  await query("update public.conversations set mode='human' where id=$1",[id]); // vd. AI đã chuyển lễ tân vì khách khiếu nại
+  const sent=await app.inject({method:'POST',url:`/api/v1/inbox/conversations/${id}/messages`,headers:staff,payload:{text:'Chào anh, em là lễ tân ạ.'}});
+  expect(sent.statusCode).toBe(201);expect(sent.json().delivery_status).toBe('sent');
+  expect((await query<any>('select mode from public.conversations where id=$1',[id])).rows[0].mode).toBe('ai');
+  expect((await simulate('web','Staff AI mode','Giá phòng bao nhiêu?',ext)).json().ai_reply).toBeNull(); // lễ tân vừa nhắn → AI im
+  await query("update public.messages set created_at=now()-interval '11 minutes' where conversation_id=$1 and role='staff'",[id]);
+  expect((await simulate('web','Staff AI mode','Giá phòng bao nhiêu?',ext)).json().ai_reply.content).toMatch(/giá phòng/i);
+ });
+ it('câu "kiểm tra lại với chủ nhà" tạo câu hỏi mở; chủ nhà trả lời xong thì AI dùng lại đúng chủ đề',async()=>{
+  const ext='owner-q-'+crypto.randomUUID();const id=(await simulate('web','Owner question','Có wifi không ạ?',ext)).json().conversation_id;
+  await simulate('web','Owner question','Wifi mạnh không em?',ext); // cùng chủ đề → không tạo câu trùng
+  const open=(await app.inject({url:'/api/v1/inbox/open-questions',headers:staff})).json().filter((x:any)=>x.conversation_id===id);
+  expect(open).toHaveLength(1);expect(open[0]).toMatchObject({topic:'amen:wifi',question:'Có wifi không ạ?'});
+  const saved=await app.inject({method:'POST',url:`/api/v1/inbox/open-questions/${open[0].id}/answer`,headers:staff,payload:{answer:'Dạ có wifi miễn phí tốc độ cao ở tất cả các phòng ạ.'}});
+  expect(saved.json().status).toBe('answered');
+  expect((await query<any>("select embedding from public.kb_chunks where source='owner_answer:amen:wifi'")).rows[0].embedding).toBeNull();
+  const again=(await simulate('web','Another guest','Cho em hỏi có wifi không?','owner-q2-'+crypto.randomUUID())).json();
+  expect(again.ai_reply.content).toContain('wifi miễn phí tốc độ cao');
+  const pool=(await simulate('web','Another guest','Có hồ bơi không?','owner-q3-'+crypto.randomUUID())).json(); // chủ đề khác → không dùng câu wifi
+  expect(pool.ai_reply.content).not.toContain('wifi');expect(pool.ai_reply.content).toMatch(/kiểm tra lại với chủ nhà/);
+  const toGuest=await app.inject({method:'POST',url:`/api/v1/inbox/open-questions/${open[0].id}/send`,headers:staff});
+  expect(toGuest.statusCode).toBe(201);expect(toGuest.json().content).toContain('wifi miễn phí');
+ });
+ it('agent LLM: handoff missing_info ghi câu hỏi mở, có ví dụ lễ tân sửa và câu chủ nhà trong prompt',async()=>{
+  const ext='llm-owner-'+crypto.randomUUID();const id=(await simulate('web','LLM owner','Does the property offer scuba?',ext)).json().conversation_id;
+  const oldKey=process.env.ANTHROPIC_API_KEY,oldFetch=globalThis.fetch;process.env.ANTHROPIC_API_KEY='test-key';let step=0;let lastBody:any;
+  globalThis.fetch=(async(_input:any,init:any)=>{lastBody=JSON.parse(init.body);const content=step++===0?[{type:'tool_use',id:'tool-1',name:'handoff_to_human',input:{reason:'missing_info',summary:'Guest asks about scuba.'}}]:[{type:'text',text:'I will check with the owner.'}];return new Response(JSON.stringify({id:'msg-'+step,type:'message',role:'assistant',model:'test',content,stop_reason:step===1?'tool_use':'end_turn'}),{status:200,headers:{'content-type':'application/json'}});}) as typeof fetch;
+  try {
+   await providerAgent('Does the property offer scuba?',{property,conversation_id:id});
+   expect((await query<any>('select mode from public.conversations where id=$1',[id])).rows[0].mode).toBe('ai');
+   expect((await query<any>("select question,topic from public.open_questions where conversation_id=$1 and status='open'",[id])).rows[0]).toMatchObject({question:'Does the property offer scuba?',topic:'khac'});
+   const saved=await app.inject({method:'POST',url:`/api/v1/inbox/open-questions/${(await query<any>("select id from public.open_questions where conversation_id=$1 and status='open'",[id])).rows[0].id}/answer`,headers:staff,payload:{answer:'Chủ nhà xác nhận có tour lặn scuba.'}});
+   expect(saved.statusCode).toBe(200);
+   expect((await query<any>("select content from public.kb_chunks where property_id=$1 and source='owner_answer:khac'",[property.id])).rows[0].content).toContain('Chủ nhà xác nhận có tour lặn scuba.');
+   await providerAgent('Does the property offer scuba?',{property,conversation_id:id});
+   expect(lastBody.system).toContain('Chủ nhà xác nhận có tour lặn scuba.');
+   expect(lastBody.system).toContain('Lễ tân sửa thành: Dạ bên em chưa có hồ bơi ạ.');
+  } finally {globalThis.fetch=oldFetch;if(oldKey===undefined)delete process.env.ANTHROPIC_API_KEY;else process.env.ANTHROPIC_API_KEY=oldKey;}
+ });
  it('parses and verifies the explicitly assumed Zalo raw-body signature formula',async()=>{
   await account('zalo','oa-1','z-secret');
   const secret='z-secret',raw=JSON.stringify({oa_id:'oa-1',app_id:'123',timestamp:'123456',event_name:'user_send_text',sender:{id:'zu-1',name:'Zalo guest'},message:{msg_id:'z-mid',text:'Còn phòng không?'}});

```
