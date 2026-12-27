<?php
function batchFormula($ids,$key='RECORD_ID()'){
    return 'OR('.implode(',',array_map(fn($id)=>$key.'="'.$id.'"',$ids)).')';
}
function lookup($table,$ids,$fields){
    $rows=[];
    foreach(array_chunk(array_unique(array_filter($ids,'validId')),35) as $chunk)
        $rows+=array_intersect_key(records($table,batchFormula($chunk),$fields),array_flip($chunk));
    return $rows;
}
function one($v){
    return is_array($v)&&count($v)===1&&validId($v[0]??null)?$v[0]:null;
}
function shifts($ids,$staff,$rolesOnly=false){
    $own=[]; $out=[];
    foreach(array_chunk($ids,35) as $chunk){
        $filter='AND('.batchFormula($chunk,'{commessa}').',{destinazione}="Commessa",{presenza}="Presente")';
        $fields=['persona','pubblicazione','commessa','destinazione','presenza','inizio','fine','ruolo'];
        if(!$rolesOnly) $fields=array_merge($fields,['luogo','incarico','mezzo','alloggio','mappa_alloggio']);
        else $filter='AND('.$filter.',{ruolo}!="")';
        $rows=records('tblw7fHOQXGCd0AA4',$filter,$fields);
        foreach($rows as $s){
            if(one($s['persona']??null)===$staff&&in_array($s['commessa']??null,$chunk,true)&&
              ($s['destinazione']??'')==='Commessa'&&($s['presenza']??'')==='Presente'&&one($s['pubblicazione']??null)) $own[]=$s;
        }
    }
    $pub=lookup('tblzcDNTjgikJtFh7',array_map(fn($s)=>one($s['pubblicazione']),$own),['stato','piano','numero_pubblicazione']);
    $plans=lookup('tblonapGA0tfUB6ZG',array_map(fn($p)=>one($p['piano']??null),$pub),['giorno','pubblicazione_corrente','numero_pubblicazione']);
    foreach($own as $s){
        $id=one($s['pubblicazione']); $p=$pub[$id]??[]; $day=$plans[one($p['piano']??null)]??[];
        if(($p['stato']??'')!=='Pubblicata'||one($day['pubblicazione_corrente']??null)!==$id||
          !is_int($day['numero_pubblicazione']??null)||$day['numero_pubblicazione']<1||
          $day['numero_pubblicazione']!==($p['numero_pubblicazione']??null)||!preg_match('/^\d{4}-\d{2}-\d{2}$/D',$day['giorno']??'')||
          !strtotime($s['inizio']??'')||strtotime($s['fine']??'')<=strtotime($s['inizio'])) continue;
        unset($s['persona'],$s['pubblicazione']);
        $out[]=['giorno'=>$day['giorno']]+$s;
    }
    usort($out,fn($a,$b)=>strtotime($a['inizio'])<=>strtotime($b['inizio']));
    return $out;
}
function projectView($person,$id,$file){
    $staff=$person['id'];
    $ids=$id?[$id]:array_merge($person['Progetti assegnati']??[],$person['Progetti gestiti']??[]);
    $fields=['Project Name','Assigned Staff','Project Manager','Start Date','End Date','Città','Venue Name'];
    if($id) $fields=array_merge($fields,['Client','Status','TAG','Colore','Venue Map URL','Venue','Montaggio','Fine Montaggio','Smontaggio','Fine Smontaggio','Description','File squadra','Tasks']);
    if($file) $fields=['Assigned Staff','Project Manager','File squadra'];
    $projects=[];
    foreach(lookup('tblIdSr8eujAaVaew',$ids,$fields) as $key=>$f){
        $tech=in_array($staff,$f['Assigned Staff']??[],true);
        if(!$tech&&!in_array($staff,$f['Project Manager']??[],true)) continue;
        unset($f['Assigned Staff']);
        if(!$id){
            unset($f['Project Manager']);
            $projects[]=['id'=>$key,'manager'=>!$tech,'fields'=>$f];
            continue;
        }
        $files=[];
        foreach($f['File squadra']??[] as $a){
            if(!preg_match('/^att[a-zA-Z0-9]{14}$/D',$a['id']??'')||
              !preg_match('~^https://([a-z0-9-]+\.)*airtableusercontent\.com/[^[:space:]]+$~Di',$a['url']??'')) continue;
            if($file===$a['id']){
                $name=rawurlencode(basename(str_replace(chr(92),'/',(string)($a['filename']??'file'))));
                header("Content-Disposition: attachment; filename=download; filename*=UTF-8''".$name);
                header('Content-Type: application/octet-stream');
                header('Referrer-Policy: no-referrer');
                streamAttachment($a['url']);
                exit;
            }
            $files[]=['id'=>$a['id'],'filename'=>$a['filename']??'File squadra'];
        }
        if($file) page(404,'File non disponibile');
        $f['File squadra']=$files;
        $clients=implode(', ',array_column(lookup('tblnXwvy6waXUMzyw',$f['Client']??[],['Client Name']),'Client Name'));
        $managers=implode(', ',array_column(lookup('tblyavHvuRMgheAtn',$f['Project Manager']??[],['Name']),'Name'));
        $tasks=[];
        foreach(lookup('tbl9KfCc3CYR44vME',$f['Tasks']??[],['Task','Project','Assignee','Status','Priority','Start Date','Due Date','Ora MSR']) as $task){
            if(in_array($id,$task['Project']??[],true)&&in_array($staff,$task['Assignee']??[],true)){
                unset($task['Project'],$task['Assignee']); $tasks[]=$task;
            }
        }
        unset($f['Tasks'],$f['Client'],$f['Project Manager']);
        $event=['id'=>$id,'fields'=>$f]; $shifts=shifts([$id],$staff);
        page(200,$f['Project Name']??'Commessa','',compact('event','clients','managers','tasks','shifts'));
    }
    if($id) page(404,'Commessa non disponibile');
    $shifts=array_map(fn($s)=>array_intersect_key($s,['commessa'=>1,'ruolo'=>1]),shifts(array_column($projects,'id'),$staff,true));
    page(200,'Le mie commesse','',compact('projects','shifts'));
}
