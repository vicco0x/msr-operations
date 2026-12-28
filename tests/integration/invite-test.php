<?php
// Included only in the disposable test container with HTTP adapters replaced.
require 'tests/integration/test.php';
function records($table,$filter,$fields,$write=false){
    global $id,$active,$linked,$mode,$calls;
    if($table==='tblIdSr8eujAaVaew') return ['rec00000000000002'=>[
        'Assigned Staff'=>$mode==='removed_assignment'?[]:[$id],'Start Date'=>'2099-12-29','End Date'=>'2099-12-30'
    ]];
    if($table===AVAILABILITY_TABLE) return [$GLOBALS['availabilityId']=>$GLOBALS['availabilityFixture']];
    if(str_starts_with($filter,'AND(')){
        if(($mode==='duplicate'&&str_contains($filter,'{Email}'))||
            ($mode==='duplicate_oid'&&str_contains($filter,'{entra_oid}'))) return ['other'=>[]];
        return [];
    }
    if($mode==='read_failed'&&$calls) throw new RuntimeException('fixture outage');
    return [$id=>['Active'=>$active,'Employment Type'=>'Freelance','Email'=>'guest@example.invalid']+$linked];
}
function graphAccess(){
    if($GLOBALS['mode']==='token_error') throw new RuntimeException('fixture',403);
    return 'fixture';
}
function request($url,$headers=[],$body=null,$method='GET'){
    global $id,$calls,$mode,$linked;
    if($method==='POST'){
        $calls++;
        $payload=json_decode($body,true);
        expect($payload['invitedUserEmailAddress']==='guest@example.invalid');
        expect($payload['inviteRedirectUrl']==='https://example.invalid/operations/');
        if($mode==='throttle') throw new RuntimeException('fixture',429);
        if($mode==='ambiguous') throw new RuntimeException('fixture',503);
        if($mode==='invalid_response') return [];
        return ['invitedUser'=>['id'=>LOGIN]];
    }
    expect($method==='PATCH');
    if($mode==='write_failed') throw new RuntimeException('fixture outage');
    $linked=json_decode($body,true)['fields'];
    return ['id'=>$id,'fields'=>$linked];
}
$cfg=['origin'=>'https://example.invalid','invite_token'=>'fixture'];
$active=true;
$availabilityId='rec00000000000050';
$availabilityFixture=['Tecnico'=>[$id],'Commessa'=>['rec00000000000002'],'Dal'=>'2099-12-29','Al'=>'2099-12-30','Stato'=>'In attesa'];
$token=str_repeat('a',64);
$linked=[]; $calls=0; $mode='ok';
queryDb('INSERT INTO msr_availability_requests
    (request_id,staff_id,project_id,email_hash,token_hash,starts_on,ends_on,expires_at)
    VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP()+INTERVAL 1 DAY)',[$availabilityId,$id,'rec00000000000002',
    hash('sha256','guest@example.invalid',true),hash('sha256',$token,true),'2099-12-29','2099-12-30']);
expect(availabilityByToken(str_repeat('b',64))===null);
expect(availabilityByToken($token)['decision']==='pending');
expect(invite($id)==='availability_pending'&&$calls===0);
expect(saveAvailabilityDecision($availabilityId,'unavailable'));
expect(!saveAvailabilityDecision($availabilityId,'available'));
expect(invite($id)==='availability_pending'&&$calls===0);
queryDb("UPDATE msr_availability_requests SET decision='pending' WHERE request_id=?",[$availabilityId]);
expect(saveAvailabilityDecision($availabilityId,'available'));
expect(!saveAvailabilityDecision($availabilityId,'unavailable'));
expect(!hasAvailabilityConsent($id,hash('sha256','other@example.invalid',true)));
expect(invite($id)==='availability_pending'&&$calls===0);
$availabilityFixture['Stato']='Disponibile';
expect(hasAvailabilityConsent($id,hash('sha256','guest@example.invalid',true)));
$mode='removed_assignment';
expect(invite($id)==='availability_pending'&&$calls===0);
$mode='ok';
$availabilityFixture['Stato']='Annullata';
expect(invite($id)==='availability_pending'&&$calls===0);
$availabilityFixture['Stato']='Disponibile';
queryDb("UPDATE msr_availability_requests SET expires_at=UTC_TIMESTAMP()-INTERVAL 1 SECOND WHERE request_id=?",[$availabilityId]);
expect(availabilityByToken($token)===null);
expect(invite($id)==='availability_pending'&&$calls===0);
queryDb("UPDATE msr_availability_requests SET expires_at=UTC_TIMESTAMP()+INTERVAL 1 DAY WHERE request_id=?",[$availabilityId]);
queryDb('DELETE FROM msr_invite_events WHERE staff_id=?',[$id]);
echo "Availability gate OK: pending, declined, confirmed, replay, changed email, cancellation and expiration\n";
foreach(['write_failed','read_failed'] as $mode){
    $calls=0; $linked=[];
    $db->beginTransaction();
    expect(invite($id)==='sync_pending');
    $mode='ok';
    expect(invite($id)==='invited');
    expect(invite($id)==='already_linked');
    $linked=['entra_tid'=>TENANT,'entra_oid'=>INVITE];
    expect(invite($id)==='identity_conflict');
    $linked=[];
    expect(invite($id)==='identity_conflict');
    expect($calls===1);
    expect(queryDb('SELECT COUNT(*) FROM msr_invite_events WHERE staff_id=?',[$id])->fetchColumn()===5);
    $db->rollBack();
}
foreach(['ambiguous','invalid_response','token_error','duplicate','duplicate_oid'] as $mode){
    $calls=0;
    $db->beginTransaction();
    expect(invite($id)===($mode==='duplicate_oid'?'identity_conflict':'review'));
    expect(invite($id)==='review');
    expect($calls===(in_array($mode,['duplicate','token_error'])?0:1));
    $db->rollBack();
}
$calls=0; $mode='throttle';
$db->beginTransaction();
$active=false;
expect(invite($id)==='not_eligible'&&$calls===0);
$active=true;
for($n=1;$n<=3;$n++){
    expect(invite($id)===($n===3?'review':'retry')&&$calls===$n);
    if($n<3) expect(invite($id)==='retry'&&$calls===$n);
    queryDb("UPDATE msr_invites SET retry_at=UTC_TIMESTAMP() WHERE staff_id=?",[$id]);
}
$db->rollBack();
echo "Simulated Graph POST once, Airtable read/write recovery, conflicts, ambiguous outcomes and retry budget OK\n";

// Start independent CLI workers with separate connections and release the barrier together.
$jobs=[];
$raceId='rec'.bin2hex(random_bytes(7));
foreach(range(1,5) as $worker){
    $proc=proc_open([PHP_BINARY,'tests/integration/invite-race.php',$raceId],
        [['pipe','r'],['pipe','w'],STDERR],$pipes);
    expect(is_resource($proc));
    $jobs[]=[$proc,$pipes];
}
foreach($jobs as [$proc,$pipes]) expect(fgets($pipes[1])==="ready\n");
foreach($jobs as [$proc,$pipes]) fclose($pipes[0]);
$winners=0;
foreach($jobs as [$proc,$pipes]){
    $status=trim(stream_get_contents($pipes[1]));
    fclose($pipes[1]);
    expect(proc_close($proc)===0&&in_array($status,['reserved','pending'],true));
    if($status==='reserved') ++$winners;
}
expect($winners===1);
echo "MySQL concurrency: 5 simultaneous claims, 1 sender OK\n";
