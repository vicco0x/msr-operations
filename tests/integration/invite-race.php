<?php
// Local isolated service only. No HTTP adapters and no configuration loaded.
if(PHP_SAPI!=='cli') exit(1);
require 'operations/private/invites.php';
$db=new PDO('mysql:host=msr-test-db;dbname=Sql1031595_2;charset=utf8mb4','root','fixture',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
echo "ready\n";
fgets(STDIN);
echo reserve($argv[1],hash('sha256',$argv[1],true))['status'];
