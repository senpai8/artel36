<?php
declare(strict_types=1);

namespace Artel36;

use PDO;

final class Database
{
    public static function connect(Config $config): PDO
    {
        $host = $config->get('DB_HOST', '127.0.0.1');
        $name = $config->get('DB_NAME');
        if (!preg_match('/\A[a-zA-Z0-9_.:-]+\z/', $host)
            || !preg_match('/\A[a-zA-Z0-9_]+\z/', $name)) {
            throw new \RuntimeException('CONFIG_INVALID');
        }
        $port = $config->integer('DB_PORT', 3306, 1, 65535);
        $connectStart = hrtime(true);
        $pdo = new PDO("mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4", $config->get('DB_USER'), $config->get('DB_PASSWORD'), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_TIMEOUT => 5,
        ]);
        Metrics::record('pdo_connect', $connectStart);
        $sessionStart = hrtime(true);
        $pdo->exec("SET time_zone = '+00:00'");
        $pdo->exec("SET SESSION sql_mode = 'STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION'");
        Metrics::record('sql_session', $sessionStart);
        return $pdo;
    }
}
