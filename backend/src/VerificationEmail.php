<?php

declare(strict_types=1);

final readonly class VerificationEmail
{
    public const SUBJECT = 'Confirme seu e-mail na Botanical Essence';
    public const LOGO_CID = 'crest@botanical-essence';

    public function __construct(
        private string $name,
        private string $code,
        private string $url
    ) {
    }

    private function localHint(): string
    {
        $host = parse_url($this->url, PHP_URL_HOST);
        return in_array($host, ['localhost', '127.0.0.1', '[::1]'], true)
            ? 'Abra a página no computador em que fez o cadastro.'
            : '';
    }

    public function text(): string
    {
        $hint = $this->localHint();
        return "Botanical Essence\n\nOlá, {$this->name}!\n\nSua conta foi criada. Seu código de confirmação é {$this->code}.\n\n"
            . "Digite o código mais recente na página de confirmação.\n{$this->url}\n"
            . ($hint === '' ? '' : "{$hint}\n")
            . "\nO código vale por 10 minutos e só pode ser usado uma vez. Não o compartilhe com ninguém.\n\n"
            . "Se você não criou esta conta, ignore este e-mail.";
    }

    public function html(): string
    {
        $name = htmlspecialchars($this->name, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $code = htmlspecialchars($this->code, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $url = htmlspecialchars($this->url, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $logo = self::LOGO_CID;
        $hint = $this->localHint();
        $local = $hint === '' ? '' : '<p style="margin:12px 0 0;font-size:13px;line-height:20px;color:#586454">' . $hint . '</p>';

        return <<<HTML
<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Confirme seu e-mail na Botanical Essence</title>
  <style>
    @media only screen and (max-width:480px) {
      .outer { padding:0 !important }
      .content { padding:28px 18px !important }
      .title { font-size:29px !important;line-height:36px !important }
      .code { font-size:30px !important;letter-spacing:5px !important;padding-left:5px !important }
    }
  </style>
</head>
<body style="margin:0;padding:0;background:#f3efe5">
  <div style="display:none;max-height:0;overflow:hidden;mso-hide:all">Sua conta foi criada. Use o código de quatro dígitos para confirmar seu e-mail.</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#f3efe5">
    <tr><td class="outer" align="center" style="padding:28px 10px">
      <!--[if mso]><table role="presentation" width="560" align="center"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff"
             style="max-width:560px;font-family:Arial,Helvetica,sans-serif;color:#26361f">
        <tr>
          <td align="center" bgcolor="#1c2c19" style="padding:22px 12px 26px;border-bottom:3px solid #caaa78">
            <table role="presentation" align="center" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td width="65"><div style="height:1px;background:#9b885f;font-size:1px;line-height:1px">&nbsp;</div></td>
                <td style="padding:0 8px"><img src="cid:{$logo}" alt="" width="98" height="83" style="display:block;border:0"></td>
                <td width="65"><div style="height:1px;background:#9b885f;font-size:1px;line-height:1px">&nbsp;</div></td>
              </tr>
            </table>
            <div style="margin-top:12px;font:normal 18px/26px Georgia,'Times New Roman',serif;letter-spacing:3px;color:#faf8f1">BOTANICAL ESSENCE</div>
          </td>
        </tr>
        <tr>
          <td class="content" align="center" style="padding:34px 44px 30px">
            <h1 class="title" style="margin:0 0 16px;font:normal 36px/43px Georgia,'Times New Roman',serif;color:#1c2c19">Confirme seu e-mail</h1>
            <p style="margin:0 0 6px;font-size:16px;line-height:24px;overflow-wrap:anywhere;word-break:break-word">Olá, <strong>{$name}</strong>!</p>
            <p style="margin:0 auto 24px;max-width:390px;font-size:16px;line-height:24px;color:#465340">Sua conta foi criada. Para ativá-la, digite o código mais recente na página de confirmação.</p>
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:390px">
              <tr><td align="center" bgcolor="#faf8f1" style="border:1px solid #e8dfcc;border-radius:10px;padding:20px 4px">
                <div style="color:#58654a;font:bold 11px/16px Arial,sans-serif;letter-spacing:2px">CÓDIGO DE CONFIRMAÇÃO</div>
                <div class="code" dir="ltr" style="padding:8px 0 8px 7px;font:bold 38px/48px 'Courier New',monospace;letter-spacing:7px;color:#26361f;white-space:nowrap">{$code}</div>
                <div style="color:#586454;font-size:14px;line-height:20px">Válido por <strong>10 minutos</strong> &nbsp;·&nbsp; Uso único</div>
              </td></tr>
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:24px auto 0">
              <tr><td align="center" bgcolor="#34482a" style="border-radius:28px;mso-padding-alt:15px 26px">
                <a href="{$url}" style="display:inline-block;padding:15px 26px;color:#ffffff;font:bold 15px/20px Arial,sans-serif;text-decoration:none">Abrir página de confirmação</a>
              </td></tr>
            </table>
            {$local}
          </td>
        </tr>
        <tr>
          <td align="center" bgcolor="#faf9f5" style="border-top:1px solid #e8e5dc;padding:20px 18px;font-size:13px;line-height:21px;color:#586454">
            Não compartilhe este código com ninguém.<br>
            Se você não criou esta conta, ignore este e-mail.
          </td>
        </tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>
HTML;
    }
}
