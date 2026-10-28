<?php
declare(strict_types=1);

namespace Artel36;

use PHPMailer\PHPMailer\PHPMailer;

final class ProductionNotifier implements Notifier
{
    public function __construct(private Config $config)
    {
    }

    public function send(string $channel, array $lead): void
    {
        if ($channel === 'email') {
            $this->email($lead);
        } elseif ($channel === 'telegram') {
            $this->telegram($lead);
        } else {
            throw new \RuntimeException('DELIVERY_FAILED');
        }
    }

    private function email(array $lead): void
    {
        try {
            foreach (['SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD', 'SMTP_FROM', 'NOTIFY_TO'] as $key) {
                if ($this->config->get($key) === '') {
                    throw new \RuntimeException('CONFIG_INVALID');
                }
            }
            if (!$this->config->enabled('SMTP_RU_CONFIRMED')) {
                throw new \RuntimeException('CONFIG_INVALID');
            }
            $secure = $this->config->get('SMTP_ENCRYPTION', 'smtps');
            if (!in_array($secure, ['smtps', 'starttls'], true)
                || !preg_match('/\A[a-zA-Z0-9.-]+\z/', $this->config->get('SMTP_HOST'))) {
                throw new \RuntimeException('CONFIG_INVALID');
            }
            $mail = new PHPMailer(true);
            $mail->isSMTP();
            $mail->Host = $this->config->get('SMTP_HOST');
            $mail->Port = $this->config->integer('SMTP_PORT', 465, 1, 65535);
            $mail->SMTPAuth = true;
            $mail->Username = $this->config->get('SMTP_USER');
            $mail->Password = $this->config->get('SMTP_PASSWORD');
            $mail->SMTPSecure = $secure === 'smtps' ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
            $mail->SMTPDebug = 0;
            $mail->Timeout = 10;
            $mail->getSMTPInstance()->Timelimit = 10;
            $mail->SMTPOptions = ['ssl' => ['verify_peer' => true, 'verify_peer_name' => true, 'allow_self_signed' => false]];
            $mail->CharSet = 'UTF-8';
            $mail->Encoding = 'base64';
            $mail->setFrom($this->config->get('SMTP_FROM'), 'АРТЕЛЬ 36');
            $mail->addAddress($this->config->get('NOTIFY_TO'));
            // Stable Message-ID can help mailbox deduplication; it is not exactly-once.
            $domain = substr(strrchr($this->config->get('SMTP_FROM'), '@'), 1);
            $mail->MessageID = '<lead.' . $lead['id'] . '@' . $domain . '>';
            $mail->Subject = 'АРТЕЛЬ 36 — заявка ' . $lead['id'];
            $content = NotificationContent::email($lead);
            $mail->isHTML(true);
            $mail->Body = $content['html'];
            $mail->AltBody = $content['text'];
            if (!$mail->send()) {
                throw new \RuntimeException('SMTP_FAILED');
            }
        } catch (\Throwable $e) {
            throw new \RuntimeException('SMTP_FAILED');
        }
    }

    private function telegram(array $lead): void
    {
        $token = $this->config->get('TELEGRAM_BOT_TOKEN');
        $chat = $this->config->get('TELEGRAM_CHAT_ID');
        if (!preg_match('/\A[0-9]+:[A-Za-z0-9_-]+\z/', $token) || !preg_match('/\A-?[0-9]+\z/', $chat)) {
            throw new \RuntimeException('TELEGRAM_FAILED');
        }
        $curl = curl_init('https://api.telegram.org/bot' . $token . '/sendMessage');
        try {
            curl_setopt_array($curl, [
                CURLOPT_POST => true,
                CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
                CURLOPT_POSTFIELDS => json_encode(['chat_id' => $chat, 'text' => NotificationContent::telegram($lead), 'disable_web_page_preview' => true], JSON_THROW_ON_ERROR),
                CURLOPT_RETURNTRANSFER => true,
                CURLOPT_CONNECTTIMEOUT => 5,
                CURLOPT_TIMEOUT => 15,
                CURLOPT_FOLLOWLOCATION => false,
                CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
                CURLOPT_SSL_VERIFYPEER => true,
                CURLOPT_SSL_VERIFYHOST => 2,
                CURLOPT_PROXY => '',
            ]);
            $response = curl_exec($curl);
            $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
            $decoded = is_string($response) ? json_decode($response, true) : null;
            if ($status !== 200 || !is_array($decoded) || ($decoded['ok'] ?? null) !== true) {
                throw new \RuntimeException('TELEGRAM_FAILED');
            }
        } catch (\Throwable $e) {
            throw new \RuntimeException('TELEGRAM_FAILED');
        } finally {
            curl_close($curl);
        }
    }
}
