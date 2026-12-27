<?php
// Only run inside a disposable test container on the isolated Docker network.
function expect($ok){if(!$ok) throw new Exception('Test failed');}
require 'operations/private/vendor/autoload.php';
require 'operations/private/core.php';
require_once 'operations/private/invites.php';
$db=new PDO('mysql:host=msr-test-db;dbname=Sql1031595_2;charset=utf8mb4','root','fixture',
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
ensureLedger();
$db->beginTransaction();
$id='rec00000000000001'; $hash=hash('sha256','example@example.invalid',true);
expect(reserve($id,$hash)['status']==='reserved');
expect(reserve($id,$hash)['status']==='pending');
expect(reserve('rec00000000000002',$hash)['status']==='conflict');
expect(reserve($id,random_bytes(32))['status']==='conflict');
pauseInvite($id,'retry');
expect(reserve($id,$hash)['status']==='retry');
queryDb("UPDATE msr_invites SET retry_at=UTC_TIMESTAMP() WHERE staff_id=?",[$id]);
expect(reserve($id,$hash)['status']==='reserved');
queryDb("UPDATE msr_invites SET status='invited',guest_oid=? WHERE staff_id=?",[LOGIN,$id]);
expect(reserve($id,$hash)['guest_oid']===LOGIN);
pauseInvite($id,'review');
expect(reserve($id,$hash)['status']==='invited');
$db->rollBack();
echo "MySQL reserve, duplicates, conflicts, retry and sync OK\n";
