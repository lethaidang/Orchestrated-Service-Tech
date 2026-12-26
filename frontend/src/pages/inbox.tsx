import { InboxApp } from '../features/inbox/InboxApp';
import { resetDemo } from '../features/inbox/demo';
import { getToken, startDevSession } from '../shared/api/session';
import { renderPage } from '../shared/ui/renderPage';

const container = document.getElementById('chatos')!;
const isDev = container.dataset.dev === '1';
if (container.dataset.staffToken) startDevSession(container.dataset.staffToken);

const render = () => renderPage(container, <InboxApp isDev={isDev} />);

if (isDev && getToken()) void resetDemo().finally(render);
else render();
