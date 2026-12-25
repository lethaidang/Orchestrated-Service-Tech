import { PlatformConsole } from '../features/platform/PlatformConsole';
import { getToken } from '../shared/api/session';
import { renderPage } from '../shared/ui/renderPage';

if (getToken()) renderPage(document.getElementById('app')!, <PlatformConsole />);
else location.replace('/');
