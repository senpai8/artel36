<?php
declare(strict_types=1);

namespace Artel36;

interface Notifier
{
    /** Throw on any non-acknowledged delivery. Implementations must not log payloads. */
    public function send(string $channel, array $lead): void;
}
