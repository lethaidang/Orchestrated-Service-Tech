import { WorkspacePage } from '../features/workspace/WorkspacePage';
import { setUnauthorizedHandler } from '../shared/api/client';
import { getToken } from '../shared/api/session';
import { renderPage } from '../shared/ui/renderPage';

setUnauthorizedHandler(() => location.replace('/'));

if (getToken()) renderPage(document.getElementById('app')!, <WorkspacePage />);
else location.replace('/');
