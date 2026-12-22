// AI-service: kiến thức AI học được (câu chủ quán / nhân viên trả lời) và câu hỏi đang chờ chủ quán.
import { query } from '../../db.js';
// Tin nhắn bị thu hồi / sửa → câu AI đã học từ tin đó bị xoá / sửa theo
export async function forgetLearnedFrom(messageId: string) {
  await query('delete from svc_ai.kb_chunks where source_message_id=$1', [messageId]);
}
export async function editLearnedFrom(messageId: string, oldText: string, newText: string) {
  await query(
    'update svc_ai.kb_chunks set content=left(content,length(content)-length($2))||$3 where source_message_id=$1 and right(content,length($2))=$2',
    [messageId, oldText, newText],
  );
}
export async function latestOpenQuestion(conversationId: string) {
  return (
    (
      await query<any>(
        "select id,question,topic from svc_ai.open_questions where conversation_id=$1 and status='open' order by created_at desc limit 1",
        [conversationId],
      )
    ).rows[0] || null
  );
}
// Lưu câu trả lời của nhân viên làm kiến thức; trả về mã câu vừa học
export async function learnOwnerAnswer(
  propertyId: string,
  topic: string,
  question: string,
  answer: string,
  openQuestionId?: string | null,
) {
  const id = (
    await query<any>(
      'insert into svc_ai.kb_chunks(property_id,source,content) values($1,$2,$3) returning id',
      [propertyId, 'owner_answer:' + topic, `[${topic}] ${question.trim()}\n${answer.trim()}`],
    )
  ).rows[0].id;
  if (openQuestionId)
    await query(
      "update svc_ai.open_questions set status='answered',answer=$2,answered_at=now() where id=$1",
      [openQuestionId, answer.trim()],
    );
  return id;
}

export async function linkLearnedToMessage(kbId: string, messageId: string) {
  await query('update svc_ai.kb_chunks set source_message_id=$2 where id=$1', [kbId, messageId]);
}
export async function openQuestions(propertyId: string) {
  return (
    await query<any>(
      "select * from svc_ai.open_questions where property_id=$1 and status='open' order by created_at desc",
      [propertyId],
    )
  ).rows;
}
export async function answeredQuestion(propertyId: string, id: string) {
  return (
    (
      await query<any>(
        "select * from svc_ai.open_questions where id=$1 and property_id=$2 and status='answered'",
        [id, propertyId],
      )
    ).rows[0] || null
  );
}
// Trả lời 1 câu đang mở; các câu đang mở cùng chủ đề (trừ 'khac') đóng luôn; câu trả lời thành kiến thức của AI
export async function answerOpenQuestion(propertyId: string, id: string, answer: string) {
  const q = (
    await query<any>("select * from svc_ai.open_questions where id=$1 and property_id=$2 and status='open'", [
      id,
      propertyId,
    ])
  ).rows[0];
  if (!q) return null;
  const answered = (
    await query<any>(
      "update svc_ai.open_questions set status='answered',answer=$1,answered_at=now() where property_id=$2 and status='open' and (id=$3 or (topic=$4 and topic<>'khac')) returning *",
      [answer, propertyId, q.id, q.topic],
    )
  ).rows;
  await query('insert into svc_ai.kb_chunks(property_id,source,content) values($1,$2,$3)', [
    propertyId,
    'owner_answer:' + q.topic,
    `[${q.topic}] ${q.question}\n${answer}`,
  ]);
  return { ...answered.find((x: any) => x.id === q.id), closed: answered };
}
