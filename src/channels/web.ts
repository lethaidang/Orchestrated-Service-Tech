import type {ChannelAdapter,ChannelName} from './types.js';
export class WebAdapter implements ChannelAdapter {
 constructor(readonly channel:ChannelName='web'){}
 parseWebhook(){return [];}
 verify(){return true;}
 async send(conversation:any,text:string){console.info(`[MOCK ${this.channel}] -> ${conversation.external_user_id}: ${text}`);return {status:'sent' as const};}
}
