<?php
const AVAILABILITY_TABLE='tblRltjAaALGU4o97';

function availabilityRecord($id){
    return records(AVAILABILITY_TABLE,'RECORD_ID()="'.$id.'"',['Tecnico','Commessa','Dal','Al','Stato'],true)[$id]??[];
}
function availabilityLink($field){
    return is_array($field)&&count($field)===1&&validId($field[0]??null)?$field[0]:null;
}
function availabilityDay($value){
    if(!is_string($value)||!preg_match('/^([0-9]{4})-([0-9]{2})-([0-9]{2})$/D',$value,$m)) return false;
    return (int)$m[1]>=2000&&checkdate((int)$m[2],(int)$m[3],(int)$m[1]);
}
function availabilityEmail($staff){
    return strtolower(trim($staff['Email']??''));
}
function availabilityProject($projectId){
    return records('tblIdSr8eujAaVaew','RECORD_ID()="'.$projectId.'"',[
        'Project Name','Assigned Staff','Start Date','End Date'
    ])[$projectId]??[];
}
function availabilityProjectMatches($project,$staffId,$start,$end){
    $projectStart=$project['Start Date']??null;
    $projectEnd=$project['End Date']??$projectStart;
    return in_array($staffId,$project['Assigned Staff']??[],true)&&$projectStart===$start&&$projectEnd===$end;
}
function availabilityRequestMatches($row,$request,$staff){
    return eligible($staff)
        && availabilityProjectMatches(availabilityProject($row['project_id']),$row['staff_id'],$row['starts_on'],$row['ends_on'])
        && availabilityLink($request['Tecnico']??null)===$row['staff_id']
        && availabilityLink($request['Commessa']??null)===$row['project_id']
        && ($request['Dal']??null)===$row['starts_on']
        && ($request['Al']??null)===$row['ends_on']
        && hash_equals($row['email_hash'],hash('sha256',availabilityEmail($staff),true));
}
function hasAvailabilityConsent($staffId,$emailHash){
    $requests=queryDb(
        "SELECT * FROM msr_availability_requests WHERE staff_id=? AND email_hash=? AND decision='available'
         AND expires_at>UTC_TIMESTAMP() ORDER BY decided_at DESC LIMIT 10",
        [$staffId,$emailHash]
    )->fetchAll(PDO::FETCH_ASSOC);
    if(!$requests) return false;
    $staff=loadStaff($staffId);
    foreach($requests as $row){
        $request=availabilityRecord($row['request_id']);
        if(($request['Stato']??null)==='Disponibile'&&availabilityRequestMatches($row,$request,$staff)) return true;
    }
    return false;
}

function prepareAvailability($id){
    global $cfg;
    if(!validId($id)) reply(400,'invalid_record');
    $request=availabilityRecord($id);
    $staffId=availabilityLink($request['Tecnico']??null);
    $projectId=availabilityLink($request['Commessa']??null);
    $start=$request['Dal']??null;
    $end=$request['Al']??null;
    $rome=new DateTimeZone('Europe/Rome');
    $now=new DateTimeImmutable('now',$rome);
    if(($request['Stato']??null)!=='Da inviare'||!$staffId||!$projectId||
       !availabilityDay($start)||!availabilityDay($end)||$start>$end||$end<$now->format('Y-m-d')){
        reply(409,'invalid_availability');
    }
    $staff=loadStaff($staffId);
    $email=availabilityEmail($staff);
    if(!eligible($staff)||!filter_var($email,FILTER_VALIDATE_EMAIL)||strlen($email)>254) reply(409,'not_eligible');
    $project=availabilityProject($projectId);
    if(!availabilityProjectMatches($project,$staffId,$start,$end)) reply(409,'assignment_changed');
    $title=trim(preg_replace('/\s+/u',' ',$project['Project Name']??'')??'');
    if($title==='') reply(409,'invalid_availability');
    $expires=min($now->modify('+7 days'),(new DateTimeImmutable($end,$rome))->modify('+1 day'));
    $token=bin2hex(random_bytes(32));
    try{
        queryDb('INSERT INTO msr_availability_requests
            (request_id,staff_id,project_id,email_hash,token_hash,starts_on,ends_on,expires_at)
            VALUES (?,?,?,?,?,?,?,?)',[
                $id,$staffId,$projectId,hash('sha256',$email,true),hash('sha256',$token,true),
                $start,$end,$expires->setTimezone(new DateTimeZone('UTC'))->format('Y-m-d H:i:s')
            ]);
    }catch(PDOException $e){
        if(($e->errorInfo[1]??null)!==1062) throw $e;
        reply(409,'already_prepared');
    }
    $from=(new DateTimeImmutable($start,$rome))->format('d/m/Y');
    $to=(new DateTimeImmutable($end,$rome))->format('d/m/Y');
    $url=$cfg['origin'].ROOT.'/availability/'.$token;
    reply(200,'prepared',[
        'email'=>$email,'subject'=>'Disponibilità · '.$title,
        'message'=>"Ciao, sei disponibile per la commessa $title dal $from al $to?\n\n"
            ."Per rispondere, apri questo link e seleziona «Sono disponibile» o «Non sono disponibile».\n$url\n\n"
            ."Se sei disponibile e non hai ancora accesso a MSR Operations, riceverai l’invito Microsoft in una seconda mail.\n\nMilano Show Rent",
        'url'=>$url
    ]);
}

function availabilityByToken($token){
    return queryDb('SELECT * FROM msr_availability_requests WHERE token_hash=? AND expires_at>UTC_TIMESTAMP()',
        [hash('sha256',$token,true)])->fetch(PDO::FETCH_ASSOC)?:null;
}
function saveAvailabilityDecision($requestId,$choice){
    if(!in_array($choice,['available','unavailable'],true)) return false;
    return queryDb("UPDATE msr_availability_requests SET decision=?,decided_at=UTC_TIMESTAMP()
        WHERE request_id=? AND decision='pending' AND expires_at>UTC_TIMESTAMP()",[$choice,$requestId])->rowCount()===1;
}

function finishAvailability($row){
    global $cfg;
    $request=availabilityRecord($row['request_id']);
    if(!availabilityRequestMatches($row,$request,loadStaff($row['staff_id']))||
       !in_array($request['Stato']??null,['In attesa','Disponibile','Non disponibile'],true)){
        queryDb('UPDATE msr_availability_requests SET expires_at=LEAST(expires_at,UTC_TIMESTAMP()),processed_at=UTC_TIMESTAMP() WHERE request_id=?',[$row['request_id']]);
        return 'request_changed';
    }
    $status=$row['decision']==='available'?'Disponibile':'Non disponibile';
    if(($request['Stato']??null)!==$status){
        airtableSlot();
        $updated=request(BASE.AVAILABILITY_TABLE.'/'.$row['request_id'],
            ['Authorization: Bearer '.$cfg['invite_token'],'Content-Type: application/json'],
            json_encode(['fields'=>['Stato'=>$status]],JSON_THROW_ON_ERROR),'PATCH');
        if(($updated['fields']['Stato']??null)!==$status) throw new RuntimeException();
    }
    $outcome=$row['decision']==='available'?invite($row['staff_id']):'declined';
    queryDb('UPDATE msr_availability_requests SET processed_at=UTC_TIMESTAMP() WHERE request_id=?',[$row['request_id']]);
    return $outcome;
}
function recoverAvailability(){
    $rows=queryDb("SELECT * FROM msr_availability_requests WHERE processed_at IS NULL AND expires_at>UTC_TIMESTAMP()
        AND decision IN ('available','unavailable') ORDER BY decided_at LIMIT 3")->fetchAll(PDO::FETCH_ASSOC);
    foreach($rows as $row){
        try{finishAvailability($row);}
        catch(Throwable $e){error_log('MSR availability sync '.get_class($e).' '.basename($e->getFile()).' '.$e->getLine());}
    }
}
function availabilityPage($token,$method){
    global $cfg;
    if(!in_array($method,['GET','POST'],true)) page(405,'Metodo non disponibile');
    if(($cfg['invites_enabled']??false)!==true) page(503,'Disponibilità temporaneamente sospesa');
    connectInviteDb();
    $row=availabilityByToken($token);
    if(!$row) page(404,'Richiesta scaduta o non disponibile');
    if($row['decision']!=='pending') page(200,'Risposta già registrata');
    $request=availabilityRecord($row['request_id']);
    if(($request['Stato']??null)!=='In attesa'||!availabilityRequestMatches($row,$request,loadStaff($row['staff_id']))) {
        page(409,'Richiesta modificata o non ancora disponibile');
    }
    if($method==='GET'){
        $start=(new DateTimeImmutable($row['starts_on']))->format('d/m/Y');
        $end=(new DateTimeImmutable($row['ends_on']))->format('d/m/Y');
        $url=ROOT.'/availability/'.$token;
        $project=records('tblIdSr8eujAaVaew','RECORD_ID()="'.$row['project_id'].'"',['Project Name'])[$row['project_id']]??[];
        $title=htmlspecialchars($project['Project Name']??'questa commessa',ENT_QUOTES);
        page(200,'Conferma la disponibilità','<p>Sei disponibile per <strong>'.$title.'</strong> dal '.$start.' al '.$end.'?</p>'
            .'<form class="availability-form" action="'.$url.'" method="post"><button type="submit" name="decision" value="available">Sono disponibile</button>'
            .'<button type="submit" name="decision" value="unavailable">Non sono disponibile</button></form>');
    }
    $choice=$_POST['decision']??null;
    if(($_SERVER['HTTP_ORIGIN']??'')!==$cfg['origin']||!in_array($choice,['available','unavailable'],true)) {
        page(403,'Richiesta non valida');
    }
    if(!saveAvailabilityDecision($row['request_id'],$choice)) go(ROOT.'/availability/'.$token);
    $row['decision']=$choice;
    try{finishAvailability($row);}
    catch(Throwable $e){error_log('MSR availability sync '.get_class($e).' '.basename($e->getFile()).' '.$e->getLine());}
    go(ROOT.'/availability/'.$token);
}
