# Legal agreement template setup

The guest facing agreement is disabled until the owner supplies and vets the final legal wording. Place reviewed UTF-8 HTML at `templates/agreement-legal.html`, using placeholders such as `{{booking_code}}`, `{{guest_full_name}}`, `{{guest_phone}}`, `{{guest_country}}`, `{{id_type_label}}`, `{{room_name}}`, `{{check_in_date}}`, `{{check_out_date}}`, `{{total_amount}}`, `{{deposit_amount}}`, `{{balance_amount}}`, and `{{agreement_link}}`. The server HTML-escapes each replacement, stores a SHA-256 of the rendered copy, and records acceptance time, typed name, IP address, and user agent. Until the file exists, staff agreement creation returns 409 and the AI proceeds to the deposit step without sending agreement copy.

Run `node scripts/integration-demo.mjs` against the dev server to exercise the Zalo profile, consent, ID images, reservation, legal-template gate, and deposit flow.
