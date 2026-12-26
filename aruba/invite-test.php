<?php
// Test doubles loaded only inside the disposable container.
require 'aruba/test.php';
require_once 'applicazione/private/invites.php';
function records($table,$filter,$fields,$write=false){
    global $id;
    if(str_starts_with($filter,'AND(')) return [];
    return [$id=>['Active'=>true,'Employment Type'=>'Freelance','Email'=>'guest@example.invalid']+($GLOBALS['linked']??[])];
}
function graphAccess(){return 'fixture';}
function request($url,$headers=[],$body=null,$method='GET'){
    global $calls,$fail;
    if($method==='POST'){
        $calls++;
        expect(json_decode($body,true)['invitedUserEmailAddress']==='guest@example.invalid');
        return ['invitedUser'=>['id'=>LOGIN]];
    }
    expect($method==='PATCH');
    if($fail) throw new RuntimeException();
    $GLOBALS['linked']=json_decode($body,true)['fields'];
}
$cfg=['origin'=>'https://example.invalid','invite_token'=>'fixture'];
$calls=0; $fail=true;
$db->beginTransaction();
expect(invite($id)==='sync_pending');
$fail=false;
expect(invite($id)==='invited');
expect(invite($id)==='already_linked');
expect($calls===1);
$db->rollBack();
echo "Simulated Graph POST once, Airtable write recovered OK\n";
