export const GENERIC_SERVER_ERROR = "Algo deu errado. Tente novamente em instantes.";

export function toSafeAuthErrorMessage(rawCodeOrMessage?: string): string {
  const text = (rawCodeOrMessage ?? "").toLowerCase();
  if (text.includes("invalid login credentials") || text.includes("invalid_credentials")) {
    return "E-mail ou senha inválidos.";
  }
  if (text.includes("email not confirmed")) {
    return "Confirme seu e-mail antes de entrar.";
  }
  if (
    text.includes("already registered") ||
    text.includes("already exists") ||
    text.includes("user_already_exists")
  ) {
    return "Não foi possível concluir o cadastro com este e-mail.";
  }
  if (
    text.includes("rate limit") ||
    text.includes("too many requests") ||
    text.includes("over_email_send_rate_limit")
  ) {
    return "Muitas tentativas seguidas. Aguarde um momento e tente novamente.";
  }
  if (text.includes("only request this after")) {
    return "Aguarde alguns segundos antes de solicitar outro e-mail.";
  }
  if (text.includes("new password should be different") || text.includes("same_password")) {
    return "A nova senha precisa ser diferente da senha atual.";
  }
  if (
    text.includes("otp_expired") ||
    text.includes("token has expired") ||
    text.includes("invalid claim")
  ) {
    return "Link de recuperação inválido ou expirado. Solicite um novo e-mail.";
  }
  if (text.includes("weak_password") || text.includes("password should be")) {
    return "Sua senha ainda não atende a todos os requisitos de segurança.";
  }
  return "Não foi possível concluir o acesso agora. Tente novamente.";
}

