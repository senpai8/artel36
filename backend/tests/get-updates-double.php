<?php
declare(strict_types=1);

// Preloaded only in the CLI test child with the two native functions disabled.
if (function_exists('curl_exec') || function_exists('curl_getinfo')) {
    exit(1);
} else {
    function curl_exec(CurlHandle $handle): string
    {
        return '{"ok":true,"result":[{"message":{"chat":{"id":-42}}}]}';
    }

    function curl_getinfo(CurlHandle $handle, int $option): int
    {
        return $option === CURLINFO_RESPONSE_CODE ? 200 : 0;
    }
}
