<?php
require_once __DIR__.'/availability.php';
function queryDb($sql,$args=[]){
    global $db;
    $s=$db->prepare($sql);
    $s->execute($args);
    return $s;
}
function reserve($id,$hash){
    try{
        queryDb("INSERT INTO msr_invites(staff_id,email_hash,status) VALUES (?,?,'pending')",[$id,$hash]);
        return ['status'=>'reserved'];
    }catch(PDOException $e){if(($e->errorInfo[1]??null)!==1062) throw $e;}
    if(queryDb("UPDATE msr_invites SET status='pending',retry_at=NULL WHERE staff_id=? AND email_hash=? AND status='retry' AND retry_at<=UTC_TIMESTAMP()",[$id,$hash])->rowCount()) return ['status'=>'reserved'];
    return queryDb("SELECT status,guest_oid,invited_at FROM msr_invites WHERE staff_id=? AND email_hash=?",[$id,$hash])->fetch(PDO::FETCH_ASSOC)?:['status'=>'conflict'];
}
function pauseInvite($id,$status){
    if($status==='retry'&&(int)queryDb("SELECT COUNT(*) FROM msr_invite_events WHERE staff_id=? AND outcome='retry' AND created_at>=CURRENT_TIMESTAMP-INTERVAL 24 HOUR",[$id])->fetchColumn()>=2) $status='review';
    queryDb("UPDATE msr_invites SET status=?,retry_at=IF(?='retry',UTC_TIMESTAMP()+INTERVAL 1 HOUR,NULL) WHERE staff_id=? AND status='pending'",[$status,$status,$id]);
    return $status;
}
function graphAccess(){
    $r=exchange(['grant_type'=>'client_credentials','scope'=>'https://graph.microsoft.com/.default'],true);
    if(empty($r['access_token'])) throw new RuntimeException();
    return $r['access_token'];
}
function eligible($f){
    return ($f['Active']??false)===true&&empty($f['Rimosso da Entra'])&&($f['Employment Type']??'')==='Freelance';
}
function loadStaff($id){
    return records('tblyavHvuRMgheAtn','RECORD_ID()="'.$id.'"',['Active','Rimosso da Entra','Employment Type','Email','entra_tid','entra_oid','Invitato il'],true)[$id]??[];
}
function invite($id){
    if(!validId($id)) return 'invalid_record';
    $outcome='service_unavailable';
    try{
        $outcome=processInvitation($id);
        return $outcome==='waiting'?'retry':$outcome;
    }finally{
        // Never log Graph/Airtable response bodies or the email address.
        queryDb('INSERT INTO msr_invite_events(staff_id,outcome) VALUES (?,?)',[$id,$outcome]);
    }
}
function hasDuplicateOid($id,$oid){
    return (bool)records('tblyavHvuRMgheAtn','AND({entra_oid}="'.$oid.'",RECORD_ID()!="'.$id.'")',['entra_oid'],true);
}
function processInvitation($id){
    global $cfg;
    $f=loadStaff($id);
    if(!eligible($f)) return 'not_eligible';
    $previous=queryDb('SELECT guest_oid,status,email_hash FROM msr_invites WHERE staff_id=?',[$id])->fetch(PDO::FETCH_ASSOC);
    $email=strtolower(trim($f['Email']??''));
    $hash=hash('sha256',$email,true);
    if(!empty($f['entra_oid'])||!empty($f['entra_tid'])){
        if(!uuid($f['entra_oid']??null)||($f['entra_tid']??null)!==TENANT||
            ($previous && ($previous['guest_oid']!==$f['entra_oid'] || $previous['email_hash']!==$hash))||
            hasDuplicateOid($id,$f['entra_oid'])) return 'identity_conflict';
        queryDb("UPDATE msr_invites SET status='synced',retry_at=NULL WHERE staff_id=? AND guest_oid=? AND status='invited'",[$id,$f['entra_oid']]);
        return 'already_linked';
    }
    if(strlen($email)>254||!filter_var($email,FILTER_VALIDATE_EMAIL)||strpbrk($email,chr(34).chr(92))!==false) return 'invalid_email';
    // A removed identity must be reconciled by IT, never silently restored.
    if(($previous['status']??'')==='synced') return 'identity_conflict';
    if(($previous['status']??'')!=='invited'&&!hasAvailabilityConsent($id,$hash)) return 'availability_pending';
    $row=reserve($id,$hash);
    if($row['status']==='reserved'){
        // Fail closed on ambiguous identity. Re-check just before Graph.
        try{
            $duplicates=records('tblyavHvuRMgheAtn','AND(LOWER(TRIM({Email}))="'.$email.'",RECORD_ID()!="'.$id.'")',['Email'],true);
            if($duplicates) return pauseInvite($id,'review');
            $token=graphAccess();
            $fresh=loadStaff($id);
            if(!eligible($fresh)||strtolower(trim($fresh['Email']??''))!==$email||
               !empty($fresh['entra_tid'])||!empty($fresh['entra_oid'])||!hasAvailabilityConsent($id,$hash)) return pauseInvite($id,'review');
        }catch(Throwable $e){
            // No invitation POST yet. A limited retry is safe for transient errors.
            return pauseInvite($id,in_array($e->getCode(),[400,401,403],true)?'review':'retry');
        }
        try{
            $result=request('https://graph.microsoft.com/v1.0/invitations',['Authorization: Bearer '.$token,'Content-Type: application/json'],
              json_encode(['invitedUserEmailAddress'=>$email,'inviteRedirectUrl'=>$cfg['origin'].ROOT.'/','sendInvitationMessage'=>true],JSON_THROW_ON_ERROR),'POST');
        }catch(Throwable $e){return pauseInvite($id,$e->getCode()===429?'retry':'review');}
        $oid=$result['invitedUser']['id']??null;
        if(!uuid($oid)) return pauseInvite($id,'review');
        $when=gmdate('Y-m-d H:i:s');
        try{
            $saved=queryDb("UPDATE msr_invites SET status='invited',guest_oid=?,invited_at=?,retry_at=UTC_TIMESTAMP()+INTERVAL 1 HOUR WHERE staff_id=? AND status='pending'",[$oid,$when,$id]);
            if(!$saved->rowCount()) throw new RuntimeException();
        }catch(PDOException $e){
            if(($e->errorInfo[1]??null)!==1062) throw $e;
            return pauseInvite($id,'review');
        }
    }elseif($row['status']==='invited'){
        $oid=$row['guest_oid']; $when=$row['invited_at'];
    }else return $row['status']==='retry'?'waiting':$row['status'];
    if(!uuid($oid)||!$when) return 'identity_conflict';
    try{
        $duplicate=hasDuplicateOid($id,$oid);
        $current=loadStaff($id);
    }catch(Throwable){return 'sync_pending';}
    if(!eligible($current)||strtolower(trim($current['Email']??''))!==$email||
       ($current['entra_oid']??$oid)!==$oid||($current['entra_tid']??TENANT)!==TENANT||$duplicate){
        queryDb("UPDATE msr_invites SET status='review',retry_at=NULL WHERE staff_id=? AND status='invited'",[$id]);
        return 'identity_conflict';
    }
    try{
        airtableSlot();
        $updated=request(BASE.'tblyavHvuRMgheAtn/'.$id,['Authorization: Bearer '.$cfg['invite_token'],'Content-Type: application/json'],
            json_encode(['fields'=>['entra_tid'=>TENANT,'entra_oid'=>$oid,'Invitato il'=>str_replace(' ','T',$when).'Z']],JSON_THROW_ON_ERROR),'PATCH');
        if(($updated['id']??null)!==$id||($updated['fields']['entra_oid']??null)!==$oid||
           ($updated['fields']['entra_tid']??null)!==TENANT) return 'sync_pending';
    }catch(Throwable){return 'sync_pending';}
    queryDb("UPDATE msr_invites SET status='synced',retry_at=NULL WHERE staff_id=? AND status='invited'",[$id]);
    return 'invited';
}
function reply($code,$status,$more=[]){
    http_response_code($code);
    header('Content-Type: application/json');
    exit(json_encode(['status'=>$status]+$more));
}
function ensureLedger(){
    queryDb('SELECT staff_id,email_hash,status,guest_oid,invited_at,retry_at FROM msr_invites LIMIT 0');
    queryDb('SELECT event_id,staff_id,outcome,created_at FROM msr_invite_events LIMIT 0');
    // A partial import must not disable the uniqueness guarantees.
    $keys=[];
    foreach(queryDb('SHOW INDEX FROM msr_invites')->fetchAll(PDO::FETCH_ASSOC) as $index){
        if(!$index['Non_unique']) $keys[$index['Key_name']][]=$index['Column_name'];
    }
    foreach(['staff_id','email_hash','guest_oid'] as $name){
        if(!in_array([$name],$keys,true)) throw new RuntimeException('Invalid ledger schema');
    }
}
function connectInviteDb(){
    global $cfg,$db;
    if($cfg['db_host']!=='wbb2t5aahs.zonewb.mysql-aruba.it'||$cfg['db_name']!=='Sql1031595_2'||
      !$cfg['invite_token']||$cfg['invite_token']===$cfg['read_token']) throw new RuntimeException();
    $db=new PDO('mysql:host='.$cfg['db_host'].';dbname=Sql1031595_2;charset=utf8mb4',$cfg['db_user'],$cfg['db_pass'],
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
}
function hook(){
    global $cfg,$db;
    if($_SERVER['REQUEST_METHOD']!=='POST') reply(405,'method_not_allowed');
    if(strlen($cfg['hook_secret'])<32||!hash_equals($cfg['hook_secret'],$_SERVER['HTTP_X_HOOK_SECRET']??'')) reply(403,'forbidden');
    $raw=file_get_contents('php://input',false,null,0,1025);
    if($raw===false||strlen($raw)>1024) reply(400,'invalid_record');
    $data=json_decode($raw,true);
    if(!is_array($data)||count($data)!==1) reply(400,'invalid_record');
    $action=$data['action']??'';
    $enabled=$cfg['invites_enabled']===true;
    if(!$enabled&&$action!=='check') reply(503,'disabled');
    connectInviteDb();
    ensureLedger();
    if(isset($data['availabilityRecordId'])) prepareAvailability($data['availabilityRecordId']);
    if($action==='check'){
        queryDb('SELECT request_id, staff_id, email_hash, decision, expires_at FROM msr_availability_requests LIMIT 0');
        records('tblyavHvuRMgheAtn','FALSE()',['Active','Rimosso da Entra','Employment Type','Email','entra_oid','entra_tid','Invitato il'],true);
        records(AVAILABILITY_TABLE,'FALSE()',['Stato'],true);
        graphAccess();
        reply(200,'checked',['enabled'=>$enabled]);
    }
    if($action==='retry_due'){
        recoverAvailability();
        $results=[];
        foreach(queryDb("SELECT staff_id FROM msr_invites WHERE status IN ('retry','invited') AND retry_at<=UTC_TIMESTAMP() ORDER BY retry_at LIMIT 3")->fetchAll(PDO::FETCH_COLUMN) as $id){
            try{$status=invite($id);}catch(Throwable){$status='service_unavailable';}
            if(in_array($status,['invalid_record','identity_conflict','invalid_email','not_eligible','conflict','availability_pending'],true))
                queryDb("UPDATE msr_invites SET status='review',retry_at=NULL WHERE staff_id=? AND status IN ('retry','invited')",[$id]);
            else queryDb("UPDATE msr_invites SET retry_at=UTC_TIMESTAMP()+INTERVAL 1 HOUR WHERE staff_id=? AND status IN ('retry','invited') AND retry_at<=UTC_TIMESTAMP()",[$id]);
            $results[$status]=($results[$status]??0)+1;
        }
        reply(200,'completed',['results'=>$results]);
    }
    if(!validId($data['recordId']??null)) reply(400,'invalid_record');
    reply(200,invite($data['recordId']));
}
