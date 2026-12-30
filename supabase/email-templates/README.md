# Templates de E-mail (Resend / Auth)

Todos os templates usam layout em tabela com CSS inline (compatível com Gmail, Outlook e Apple Mail) e a variável oficial `{{ .ConfirmationURL }}`.

| Arquivo | Uso no Painel de Auth | Assunto sugerido |
| :--- | :--- | :--- |
| `confirm-signup.html` | **Confirm signup** (Confirmação de e-mail) | `Confirme seu e-mail e entre em campo — Brasfoot Web` |
| `reset-password.html` | **Reset password** (Troca / redefinição de senha) | `Redefina sua senha — Brasfoot Web` |
| `magic-link.html` | **Magic link** (Acesso rápido sem senha) | `Seu link rápido de acesso — Brasfoot Web` |
| `change-email.html` | **Change email address** (Troca de e-mail) | `Confirme seu novo e-mail — Brasfoot Web` |

## Como usar com Resend
1. No painel de **Authentication → Emails → SMTP Settings**, ative SMTP customizado apontando para o Resend (`smtp.resend.com`, porta `465`, usuário `resend`, senha = sua API Key do Resend).
2. Em **Authentication → Emails → Templates**, cole o conteúdo HTML de cada arquivo acima no respectivo template e configure o assunto sugerido.
3. Em **Authentication → URL Configuration**, adicione:
   - `http://localhost:3000/` (desenvolvimento)
   - `http://localhost:3000/auth/reset-password` (redefinição de senha)
   - E as mesmas rotas do seu domínio em produção.

