-- Update demo F&B property brand name to ChatOST
update public.properties
   set name = 'ChatOST',
       bank_holder = 'CHATOST'
 where slug = 'hostia-demo-homestay';

update public.messages
   set content = replace(content, 'Bếp Mộc', 'ChatOST')
 where content like '%Bếp Mộc%';
