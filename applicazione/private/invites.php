<?php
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
    global $cfg;
    if(!validId($id)) return 'invalid_record';
    $f=loadStaff($id);
    if(!eligible($f)) return 'not_eligible';
    if(!empty($f['entra_oid'])||!empty($f['entra_tid'])){
        if(!uuid($f['entra_oid']??null)||($f['entra_tid']??null)!==TENANT) return 'identity_conflict';
        queryDb("UPDATE msr_invites SET status='synced',retry_at=NULL WHERE staff_id=? AND guest_oid=? AND status='invited'",[$id,$f['entra_oid']]);
        return 'already_linked';
    }
    $email=strtolower(trim($f['Email']??''));
    if(strlen($email)>254||!filter_var($email,FILTER_VALIDATE_EMAIL)) return 'invalid_email';
    $hash=hash('sha256',$email,true);
    $row=reserve($id,$hash);
    if($row['status']==='reserved'){
        try{$token=graphAccess();}catch(Throwable){return pauseInvite($id,'retry');}
        try{
            $result=request('https://graph.microsoft.com/v1.0/invitations',['Authorization: Bearer '.$token,'Content-Type: application/json'],
              json_encode(['invitedUserEmailAddress'=>$email,'inviteRedirectUrl'=>$cfg['origin'].ROOT.'/operations','sendInvitationMessage'=>true],JSON_THROW_ON_ERROR),'POST');
        }catch(Throwable $e){return pauseInvite($id,$e->getCode()===429?'retry':'review');}
        $oid=$result['invitedUser']['id']??null;
        if(!uuid($oid)) return pauseInvite($id,'review');
        $when=gmdate('Y-m-d H:i:s');
        if(!queryDb("UPDATE msr_invites SET status='invited',guest_oid=?,invited_at=?,retry_at=UTC_TIMESTAMP()+INTERVAL 1 HOUR WHERE staff_id=? AND status='pending'",[$oid,$when,$id])->rowCount()) throw new RuntimeException();
    }elseif($row['status']==='invited'){
        $oid=$row['guest_oid']; $when=$row['invited_at'];
    }else return $row['status'];
    $current=loadStaff($id);
    if(!eligible($current)||strtolower(trim($current['Email']??''))!==$email||
       ($current['entra_oid']??$oid)!==$oid||($current['entra_tid']??TENANT)!==TENANT||
       records('tblyavHvuRMgheAtn','AND({entra_oid}="'.$oid.'",RECORD_ID()!="'.$id.'")',['entra_oid'],true)){
        queryDb("UPDATE msr_invites SET status='review',retry_at=NULL WHERE staff_id=? AND status='invited'",[$id]);
        return 'identity_conflict';
    }
    try{
        airtableSlot();
        request(BASE.'tblyavHvuRMgheAtn/'.$id,['Authorization: Bearer '.$cfg['invite_token'],'Content-Type: application/json'],
            json_encode(['fields'=>['entra_tid'=>TENANT,'entra_oid'=>$oid,'Invitato il'=>str_replace(' ','T',$when).'Z']]),'PATCH');
    }catch(Throwable){return 'sync_pending';}
    queryDb("UPDATE msr_invites SET status='synced',retry_at=NULL WHERE staff_id=? AND status='invited'",[$id]);
    return 'invited';
}
function reply($code,$status,$more=[]){
    http_response_code($code);
    header('Content-Type: application/json');
    exit(json_encode(['status'=>$status]+$more));
}
function hook(){
    global $cfg,$db;
    if($_SERVER['REQUEST_METHOD']!=='POST') reply(405,'method_not_allowed');
    if(strlen($cfg['hook_secret'])<32||!hash_equals($cfg['hook_secret'],$_SERVER['HTTP_X_HOOK_SECRET']??'')) reply(403,'forbidden');
    $data=json_decode(file_get_contents('php://input',false,null,0,1025),true);
    if(!is_array($data)||count($data)!==1) reply(400,'invalid_record');
    $action=$data['action']??'';
    $enabled=$cfg['invites_enabled']===true;
    if(!$enabled&&$action!=='check') reply(503,'disabled');
    if($cfg['db_host']!=='wbb2t5aahs.zonewb.mysql-aruba.it'||$cfg['db_name']!=='Sql1031595_2'||
      !$cfg['invite_token']||$cfg['invite_token']===$cfg['read_token']) throw new RuntimeException();
    $db=new PDO('mysql:host='.$cfg['db_host'].';dbname=Sql1031595_2;charset=utf8mb4',$cfg['db_user'],$cfg['db_pass'],
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
    if($action==='check'){
        queryDb('SELECT staff_id,email_hash,status,guest_oid,invited_at,retry_at FROM msr_invites LIMIT 0');
        records('tblyavHvuRMgheAtn','FALSE()',['Active','Rimosso da Entra','Employment Type','Email','entra_oid','entra_tid','Invitato il'],true);
        graphAccess();
        reply(200,'checked',['enabled'=>$enabled]);
    }
    if($action==='retry_due'){
        $results=[];
        foreach(queryDb("SELECT staff_id FROM msr_invites WHERE status IN ('retry','invited') AND retry_at<=UTC_TIMESTAMP() ORDER BY retry_at LIMIT 3")->fetchAll(PDO::FETCH_COLUMN) as $id){
            try{$status=invite($id);}catch(Throwable){$status='service_unavailable';}
            if(in_array($status,['invalid_record','identity_conflict','invalid_email','not_eligible','conflict'],true))
                queryDb("UPDATE msr_invites SET status='review',retry_at=NULL WHERE staff_id=? AND status IN ('retry','invited')",[$id]);
            else queryDb("UPDATE msr_invites SET retry_at=UTC_TIMESTAMP()+INTERVAL 1 HOUR WHERE staff_id=? AND status IN ('retry','invited') AND retry_at<=UTC_TIMESTAMP()",[$id]);
            $results[$status]=($results[$status]??0)+1;
        }
        reply(200,'completed',['results'=>$results]);
    }
    if(!validId($data['recordId']??null)) reply(400,'invalid_record');
    reply(200,invite($data['recordId']));
}
