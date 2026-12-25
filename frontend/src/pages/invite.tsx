import { InviteForm } from '../features/invite/InviteForm';
import { renderPage } from '../shared/ui/renderPage';

renderPage(
  document.getElementById('app')!,
  <InviteForm token={new URLSearchParams(location.search).get('token') ?? ''} />,
);
