-- MySQL dump 10.13  Distrib 8.0.31, for Win64 (x86_64)
--
-- Host: localhost    Database: ilhbs_prod_db
-- ------------------------------------------------------
-- Server version	8.0.31

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Temporary view structure for view `vw_bag_physical_check_report`
--

DROP TABLE IF EXISTS `vw_bag_physical_check_report`;
/*!50001 DROP VIEW IF EXISTS `vw_bag_physical_check_report`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `vw_bag_physical_check_report` AS SELECT 
 1 AS `report_id`,
 1 AS `Date`,
 1 AS `STD/ETD`,
 1 AS `Inbound Flt. No`,
 1 AS `Inbound Flt. Origin`,
 1 AS `Airline`,
 1 AS `FlightNo`,
 1 AS `BagTagNo`,
 1 AS `PAXName`,
 1 AS `Seq No`,
 1 AS `PaxID`,
 1 AS `BagLandedTime`,
 1 AS `InformedAt`,
 1 AS `ReinformedAt`,
 1 AS `PAXReportedAt`,
 1 AS `CISFEscotedBy`,
 1 AS `AirlineEscortedBy`,
 1 AS `BagClearedAt`,
 1 AS `BagClearedBy`,
 1 AS `ItemFound`,
 1 AS `ItemQuantity`,
 1 AS `ItemDecision`,
 1 AS `StickerNo`,
 1 AS `DetectedBy`,
 1 AS `DetectedAtLocation`,
 1 AS `Terminal`,
 1 AS `DecisionTaken`,
 1 AS `ETDResult`,
 1 AS `Remark`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `vw_bag_physical_check_archival_report`
--

DROP TABLE IF EXISTS `vw_bag_physical_check_archival_report`;
/*!50001 DROP VIEW IF EXISTS `vw_bag_physical_check_archival_report`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `vw_bag_physical_check_archival_report` AS SELECT 
 1 AS `report_id`,
 1 AS `Date`,
 1 AS `STD/ETD`,
 1 AS `Inbound Flt. No`,
 1 AS `Inbound Flt. Origin`,
 1 AS `Airline`,
 1 AS `FlightNo`,
 1 AS `BagTagNo`,
 1 AS `PAXName`,
 1 AS `Seq No`,
 1 AS `PaxID`,
 1 AS `BagLandedTime`,
 1 AS `InformedAt`,
 1 AS `ReinformedAt`,
 1 AS `PAXReportedAt`,
 1 AS `CISFEscotedBy`,
 1 AS `AirlineEscortedBy`,
 1 AS `BagClearedAt`,
 1 AS `BagClearedBy`,
 1 AS `ItemFound`,
 1 AS `ItemQuantity`,
 1 AS `ItemDecision`,
 1 AS `StickerNo`,
 1 AS `DetectedBy`,
 1 AS `DetectedAtLocation`,
 1 AS `Terminal`,
 1 AS `DecisionTaken`,
 1 AS `ETDResult`,
 1 AS `Remark`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `vw_duty_allocation_report`
--

DROP TABLE IF EXISTS `vw_duty_allocation_report`;
/*!50001 DROP VIEW IF EXISTS `vw_duty_allocation_report`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `vw_duty_allocation_report` AS SELECT 
 1 AS `Date`,
 1 AS `Perner`,
 1 AS `Name`,
 1 AS `Terminal`,
 1 AS `Location`,
 1 AS `Shift`,
 1 AS `Start Time`,
 1 AS `End Time`,
 1 AS `Is Aed`,
 1 AS `Group`,
 1 AS `Remarks`*/;
SET character_set_client = @saved_cs_client;

--
-- Temporary view structure for view `vw_bag_physical_check_new_archival_report`
--

DROP TABLE IF EXISTS `vw_bag_physical_check_new_archival_report`;
/*!50001 DROP VIEW IF EXISTS `vw_bag_physical_check_new_archival_report`*/;
SET @saved_cs_client     = @@character_set_client;
/*!50503 SET character_set_client = utf8mb4 */;
/*!50001 CREATE VIEW `vw_bag_physical_check_new_archival_report` AS SELECT 
 1 AS `report_id`,
 1 AS `Date`,
 1 AS `STD/ETD`,
 1 AS `Inbound Flt. No`,
 1 AS `Inbound Flt. Origin`,
 1 AS `Airline`,
 1 AS `FlightNo`,
 1 AS `BagTagNo`,
 1 AS `PAXName`,
 1 AS `Seq No`,
 1 AS `PaxID`,
 1 AS `BagLandedTime`,
 1 AS `InformedAt`,
 1 AS `ReinformedAt`,
 1 AS `PAXReportedAt`,
 1 AS `CISFEscotedBy`,
 1 AS `AirlineEscortedBy`,
 1 AS `BagClearedAt`,
 1 AS `BagClearedBy`,
 1 AS `ItemFound`,
 1 AS `ItemQuantity`,
 1 AS `ItemDecision`,
 1 AS `StickerNo`,
 1 AS `DetectedBy`,
 1 AS `DetectedAtLocation`,
 1 AS `Terminal`,
 1 AS `DecisionTaken`,
 1 AS `ETDResult`,
 1 AS `Remark`*/;
SET character_set_client = @saved_cs_client;

--
-- Final view structure for view `vw_bag_physical_check_report`
--

/*!50001 DROP VIEW IF EXISTS `vw_bag_physical_check_report`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `vw_bag_physical_check_report` AS select `bp`.`uniqid` AS `report_id`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `Date`,date_format(`ad`.`bstist`,'%Y-%m-%d %H:%i:%s') AS `STD/ETD`,(case when ((`bg`.`inbflt` is null) or (trim(`bg`.`inbflt`) = '')) then 'N/A' else concat(left(replace(`bg`.`inbflt`,' ',''),2),' ',substr(replace(`bg`.`inbflt`,' ',''),3)) end) AS `Inbound Flt. No`,coalesce(`bg`.`inbogn`,'N/A') AS `Inbound Flt. Origin`,coalesce(`al`.`airlin`,'N/A') AS `Airline`,(case when ((`bg`.`flgtno` is null) or (trim(`bg`.`flgtno`) = '')) then 'N/A' else concat(left(replace(`bg`.`flgtno`,' ',''),2),' ',substr(replace(`bg`.`flgtno`,' ',''),3)) end) AS `FlightNo`,coalesce(`bg`.`bagtag`,'') AS `BagTagNo`,coalesce(`bg`.`paxnme`,'') AS `PAXName`,`bg`.`paxseq` AS `Seq No`,`bp`.`iddata` AS `PaxID`,date_format(`bg`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `BagLandedTime`,coalesce(`sms`.`first_informed_at`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s')) AS `InformedAt`,(case when (`sms`.`sms_count` > 1) then convert(`sms`.`last_reinformed_at` using utf8mb4) else 'N/A' end) AS `ReinformedAt`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `PAXReportedAt`,coalesce(`bp`.`cisfnm`,'N/A') AS `CISFEscotedBy`,coalesce(`bp`.`airstf`,'N/A') AS `AirlineEscortedBy`,(case when (`bc`.`uniqid` is not null) then concat(`bc`.`hnddte`,' ',`bc`.`hndtim`) else 'N/A' end) AS `BagClearedAt`,(case when (`uclr`.`uniqid` is not null) then concat(coalesce(`uclr`.`firnme`,''),(case when ((`uclr`.`lstnme` is not null) and (trim(`uclr`.`lstnme`) <> '')) then concat(' ',`uclr`.`lstnme`) else '' end),'(',`uclr`.`usrnme`,')') else 'N/A' end) AS `BagClearedBy`,coalesce(`itm`.`item_found`,'') AS `ItemFound`,coalesce(`itm`.`item_quantity`,'') AS `ItemQuantity`,coalesce(`itm`.`item_decision`,'') AS `ItemDecision`,coalesce(cast(`st`.`stickr` as char charset utf8mb4),'N/A') AS `StickerNo`,coalesce(`bp`.`dectby`,'') AS `DetectedBy`,coalesce(`lc`.`lcnnme`,'') AS `DetectedAtLocation`,coalesce(`tm`.`trmnme`,'') AS `Terminal`,coalesce(`bp`.`descsn`,'N/A') AS `DecisionTaken`,coalesce(`betd`.`etdres`,'OK') AS `ETDResult`,`bp`.`remark` AS `Remark` from (((((((((((`bagphy` `bp` left join `bagage` `bg` on((`bg`.`uniqid` = `bp`.`bagtag`))) left join (select `a1`.`uniqid` AS `uniqid`,`a1`.`bagtag` AS `bagtag`,`a1`.`termnl` AS `termnl`,`a1`.`flttyp` AS `flttyp`,`a1`.`bsttim` AS `bsttim`,`a1`.`offblk` AS `offblk`,`a1`.`cretby` AS `cretby`,`a1`.`mdfyby` AS `mdfyby`,`a1`.`deltat` AS `deltat`,`a1`.`cretat` AS `cretat`,`a1`.`mdfyat` AS `mdfyat`,`a1`.`onblki` AS `onblki`,`a1`.`onblku` AS `onblku`,`a1`.`ofblki` AS `ofblki`,`a1`.`ofblku` AS `ofblku`,`a1`.`tkeofi` AS `tkeofi`,`a1`.`tkeofu` AS `tkeofu`,`a1`.`stdist` AS `stdist`,`a1`.`stdutc` AS `stdutc`,`a1`.`etdist` AS `etdist`,`a1`.`etdutc` AS `etdutc`,`a1`.`bstist` AS `bstist`,`a1`.`bstutc` AS `bstutc`,`a1`.`archive_cycle` AS `archive_cycle` from (`bagadb` `a1` join (select `bagadb`.`bagtag` AS `bagtag`,max(`bagadb`.`uniqid`) AS `max_uniqid` from `bagadb` group by `bagadb`.`bagtag`) `a2` on(((`a1`.`bagtag` = `a2`.`bagtag`) and (`a1`.`uniqid` = `a2`.`max_uniqid`))))) `ad` on((`ad`.`bagtag` = `bg`.`uniqid`))) left join (select `airlin`.`aliata` AS `aliata`,max(`airlin`.`airlin`) AS `airlin` from `airlin` group by `airlin`.`aliata`) `al` on((`al`.`aliata` = substr(trim(`bg`.`flgtno`),1,2)))) left join (select `bagsms`.`bagtag` AS `bagtag`,count(0) AS `sms_count`,date_format(min(`bagsms`.`cretat`),'%Y-%m-%d %H:%i:%s') AS `first_informed_at`,date_format(max(`bagsms`.`cretat`),'%Y-%m-%d %H:%i:%s') AS `last_reinformed_at` from `bagsms` group by `bagsms`.`bagtag`) `sms` on((`sms`.`bagtag` = `bg`.`uniqid`))) left join (select `c1`.`uniqid` AS `uniqid`,`c1`.`bagtag` AS `bagtag`,`c1`.`stickr` AS `stickr`,`c1`.`hndovr` AS `hndovr`,`c1`.`hndpic` AS `hndpic`,`c1`.`hnddte` AS `hnddte`,`c1`.`hndtim` AS `hndtim`,`c1`.`remark` AS `remark`,`c1`.`bagstu` AS `bagstu`,`c1`.`chckby` AS `chckby`,`c1`.`usrlcn` AS `usrlcn`,`c1`.`status` AS `status`,`c1`.`cretby` AS `cretby`,`c1`.`mdfyby` AS `mdfyby`,`c1`.`deltat` AS `deltat`,`c1`.`cretat` AS `cretat`,`c1`.`mdfyat` AS `mdfyat`,`c1`.`docurl` AS `docurl`,`c1`.`phychk` AS `phychk`,`c1`.`archive_cycle` AS `archive_cycle` from (`bagclr` `c1` join (select `bagclr`.`bagtag` AS `bagtag`,max(`bagclr`.`uniqid`) AS `max_uniqid` from `bagclr` group by `bagclr`.`bagtag`) `c2` on(((`c1`.`bagtag` = `c2`.`bagtag`) and (`c1`.`uniqid` = `c2`.`max_uniqid`))))) `bc` on((`bc`.`bagtag` = `bg`.`uniqid`))) left join `usrtab` `uclr` on((`uclr`.`uniqid` = `bc`.`chckby`))) left join `stickr` `st` on((`st`.`uniqid` = `bc`.`stickr`))) left join (select `bagitm`.`bagtag` AS `bagtag`,group_concat(`bagitm`.`itmfnd` order by `bagitm`.`uniqid` ASC separator ',') AS `item_found`,group_concat(cast(`bagitm`.`itmqnt` as char charset utf8mb4) order by `bagitm`.`uniqid` ASC separator ',') AS `item_quantity`,group_concat(`bagitm`.`descsn` order by `bagitm`.`uniqid` ASC separator ',') AS `item_decision` from `bagitm` group by `bagitm`.`bagtag`) `itm` on((`itm`.`bagtag` = `bg`.`uniqid`))) left join `lcntab` `lc` on((`lc`.`uniqid` = `bp`.`dectat`))) left join `termnl` `tm` on((`tm`.`uniqid` = `lc`.`trmlid`))) left join (select `e1`.`uniqid` AS `uniqid`,`e1`.`bagtag` AS `bagtag`,`e1`.`etdres` AS `etdres`,`e1`.`remark` AS `remark`,`e1`.`bagstu` AS `bagstu`,`e1`.`chckby` AS `chckby`,`e1`.`usrlcn` AS `usrlcn`,`e1`.`status` AS `status`,`e1`.`cretby` AS `cretby`,`e1`.`mdfyby` AS `mdfyby`,`e1`.`deltat` AS `deltat`,`e1`.`cretat` AS `cretat`,`e1`.`mdfyat` AS `mdfyat`,`e1`.`archive_cycle` AS `archive_cycle` from (`bagetd` `e1` join (select `bagetd`.`bagtag` AS `bagtag`,max(`bagetd`.`uniqid`) AS `max_uniqid` from `bagetd` group by `bagetd`.`bagtag`) `e2` on(((`e1`.`bagtag` = `e2`.`bagtag`) and (`e1`.`uniqid` = `e2`.`max_uniqid`))))) `betd` on((`betd`.`bagtag` = `bg`.`uniqid`))) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `vw_bag_physical_check_archival_report`
--

/*!50001 DROP VIEW IF EXISTS `vw_bag_physical_check_archival_report`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `vw_bag_physical_check_archival_report` AS select `bp`.`uniqid` AS `report_id`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `Date`,date_format(`ad`.`bstist`,'%Y-%m-%d %H:%i:%s') AS `STD/ETD`,(case when ((`bg`.`inbflt` is null) or (trim(`bg`.`inbflt`) = '')) then 'N/A' else concat(left(replace(`bg`.`inbflt`,' ',''),2),' ',substr(replace(`bg`.`inbflt`,' ',''),3)) end) AS `Inbound Flt. No`,coalesce(`bg`.`inbogn`,'N/A') AS `Inbound Flt. Origin`,coalesce(`al`.`airlin`,'N/A') AS `Airline`,(case when ((`bg`.`flgtno` is null) or (trim(`bg`.`flgtno`) = '')) then 'N/A' else concat(left(replace(`bg`.`flgtno`,' ',''),2),' ',substr(replace(`bg`.`flgtno`,' ',''),3)) end) AS `FlightNo`,coalesce(`bg`.`bagtag`,'') AS `BagTagNo`,coalesce(`bg`.`paxnme`,'') AS `PAXName`,`bg`.`paxseq` AS `Seq No`,`bp`.`iddata` AS `PaxID`,date_format(`bg`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `BagLandedTime`,coalesce(`sms`.`first_informed_at`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s')) AS `InformedAt`,(case when (`sms`.`sms_count` > 1) then convert(`sms`.`last_reinformed_at` using utf8mb4) else 'N/A' end) AS `ReinformedAt`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `PAXReportedAt`,coalesce(`bp`.`cisfnm`,'N/A') AS `CISFEscotedBy`,coalesce(`bp`.`airstf`,'N/A') AS `AirlineEscortedBy`,(case when (`bc`.`uniqid` is not null) then concat(`bc`.`hnddte`,' ',`bc`.`hndtim`) else 'N/A' end) AS `BagClearedAt`,(case when (`uclr`.`uniqid` is not null) then concat(coalesce(`uclr`.`firnme`,''),(case when ((`uclr`.`lstnme` is not null) and (trim(`uclr`.`lstnme`) <> '')) then concat(' ',`uclr`.`lstnme`) else '' end),'(',`uclr`.`usrnme`,')') else 'N/A' end) AS `BagClearedBy`,coalesce(`itm`.`item_found`,'') AS `ItemFound`,coalesce(`itm`.`item_quantity`,'') AS `ItemQuantity`,coalesce(`itm`.`item_decision`,'') AS `ItemDecision`,coalesce(cast(`st`.`stickr` as char charset utf8mb4),'N/A') AS `StickerNo`,coalesce(`bp`.`dectby`,'') AS `DetectedBy`,coalesce(`lc`.`lcnnme`,'') AS `DetectedAtLocation`,coalesce(`tm`.`trmnme`,'') AS `Terminal`,coalesce(`bp`.`descsn`,'N/A') AS `DecisionTaken`,coalesce(`betd`.`etdres`,'OK') AS `ETDResult`,`bp`.`remark` AS `Remark` from (((((((((((`arch_bagphy` `bp` left join `arch_bagage` `bg` on((`bg`.`uniqid` = `bp`.`bagtag`))) left join (select `a1`.`arch_id` AS `arch_id`,`a1`.`uniqid` AS `uniqid`,`a1`.`bagtag` AS `bagtag`,`a1`.`termnl` AS `termnl`,`a1`.`flttyp` AS `flttyp`,`a1`.`bsttim` AS `bsttim`,`a1`.`offblk` AS `offblk`,`a1`.`cretby` AS `cretby`,`a1`.`mdfyby` AS `mdfyby`,`a1`.`deltat` AS `deltat`,`a1`.`cretat` AS `cretat`,`a1`.`mdfyat` AS `mdfyat`,`a1`.`onblki` AS `onblki`,`a1`.`onblku` AS `onblku`,`a1`.`ofblki` AS `ofblki`,`a1`.`ofblku` AS `ofblku`,`a1`.`tkeofi` AS `tkeofi`,`a1`.`tkeofu` AS `tkeofu`,`a1`.`stdist` AS `stdist`,`a1`.`stdutc` AS `stdutc`,`a1`.`etdist` AS `etdist`,`a1`.`etdutc` AS `etdutc`,`a1`.`bstist` AS `bstist`,`a1`.`bstutc` AS `bstutc`,`a1`.`archive_cycle` AS `archive_cycle`,`a1`.`arch_create_time` AS `arch_create_time` from (`arch_bagadb` `a1` join (select `arch_bagadb`.`bagtag` AS `bagtag`,max(`arch_bagadb`.`uniqid`) AS `max_uniqid` from `arch_bagadb` group by `arch_bagadb`.`bagtag`) `a2` on(((`a1`.`bagtag` = `a2`.`bagtag`) and (`a1`.`uniqid` = `a2`.`max_uniqid`))))) `ad` on((`ad`.`bagtag` = `bg`.`uniqid`))) left join (select `airlin`.`aliata` AS `aliata`,max(`airlin`.`airlin`) AS `airlin` from `airlin` group by `airlin`.`aliata`) `al` on((`al`.`aliata` = substr(trim(`bg`.`flgtno`),1,2)))) left join (select `arch_bagsms`.`bagtag` AS `bagtag`,count(0) AS `sms_count`,date_format(min(`arch_bagsms`.`cretat`),'%Y-%m-%d %H:%i:%s') AS `first_informed_at`,date_format(max(`arch_bagsms`.`cretat`),'%Y-%m-%d %H:%i:%s') AS `last_reinformed_at` from `arch_bagsms` group by `arch_bagsms`.`bagtag`) `sms` on((`sms`.`bagtag` = `bg`.`uniqid`))) left join (select `c1`.`arch_id` AS `arch_id`,`c1`.`uniqid` AS `uniqid`,`c1`.`bagtag` AS `bagtag`,`c1`.`stickr` AS `stickr`,`c1`.`hndovr` AS `hndovr`,`c1`.`hndpic` AS `hndpic`,`c1`.`hnddte` AS `hnddte`,`c1`.`hndtim` AS `hndtim`,`c1`.`remark` AS `remark`,`c1`.`bagstu` AS `bagstu`,`c1`.`chckby` AS `chckby`,`c1`.`usrlcn` AS `usrlcn`,`c1`.`status` AS `status`,`c1`.`cretby` AS `cretby`,`c1`.`mdfyby` AS `mdfyby`,`c1`.`deltat` AS `deltat`,`c1`.`cretat` AS `cretat`,`c1`.`mdfyat` AS `mdfyat`,`c1`.`docurl` AS `docurl`,`c1`.`phychk` AS `phychk`,`c1`.`archive_cycle` AS `archive_cycle`,`c1`.`arch_create_time` AS `arch_create_time` from (`arch_bagclr` `c1` join (select `arch_bagclr`.`bagtag` AS `bagtag`,max(`arch_bagclr`.`uniqid`) AS `max_uniqid` from `arch_bagclr` group by `arch_bagclr`.`bagtag`) `c2` on(((`c1`.`bagtag` = `c2`.`bagtag`) and (`c1`.`uniqid` = `c2`.`max_uniqid`))))) `bc` on((`bc`.`bagtag` = `bg`.`uniqid`))) left join `usrtab` `uclr` on((`uclr`.`uniqid` = `bc`.`chckby`))) left join `stickr` `st` on((`st`.`uniqid` = `bc`.`stickr`))) left join (select `arch_bagitm`.`bagtag` AS `bagtag`,group_concat(`arch_bagitm`.`itmfnd` order by `arch_bagitm`.`uniqid` ASC separator ',') AS `item_found`,group_concat(cast(`arch_bagitm`.`itmqnt` as char charset utf8mb4) order by `arch_bagitm`.`uniqid` ASC separator ',') AS `item_quantity`,group_concat(`arch_bagitm`.`descsn` order by `arch_bagitm`.`uniqid` ASC separator ',') AS `item_decision` from `arch_bagitm` group by `arch_bagitm`.`bagtag`) `itm` on((`itm`.`bagtag` = `bg`.`uniqid`))) left join `lcntab` `lc` on((`lc`.`uniqid` = `bp`.`dectat`))) left join `termnl` `tm` on((`tm`.`uniqid` = `lc`.`trmlid`))) left join (select `e1`.`arch_id` AS `arch_id`,`e1`.`uniqid` AS `uniqid`,`e1`.`bagtag` AS `bagtag`,`e1`.`etdres` AS `etdres`,`e1`.`remark` AS `remark`,`e1`.`bagstu` AS `bagstu`,`e1`.`chckby` AS `chckby`,`e1`.`usrlcn` AS `usrlcn`,`e1`.`status` AS `status`,`e1`.`cretby` AS `cretby`,`e1`.`mdfyby` AS `mdfyby`,`e1`.`deltat` AS `deltat`,`e1`.`cretat` AS `cretat`,`e1`.`mdfyat` AS `mdfyat`,`e1`.`archive_cycle` AS `archive_cycle`,`e1`.`arch_create_time` AS `arch_create_time` from (`arch_bagetd` `e1` join (select `arch_bagetd`.`bagtag` AS `bagtag`,max(`arch_bagetd`.`uniqid`) AS `max_uniqid` from `arch_bagetd` group by `arch_bagetd`.`bagtag`) `e2` on(((`e1`.`bagtag` = `e2`.`bagtag`) and (`e1`.`uniqid` = `e2`.`max_uniqid`))))) `betd` on((`betd`.`bagtag` = `bg`.`uniqid`))) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `vw_duty_allocation_report`
--

/*!50001 DROP VIEW IF EXISTS `vw_duty_allocation_report`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `vw_duty_allocation_report` AS select `d`.`ondate` AS `Date`,coalesce(`u`.`usrnme`,'N/A') AS `Perner`,(case when (`u`.`uniqid` is not null) then trim(concat(coalesce(`u`.`firnme`,''),' ',coalesce(`u`.`lstnme`,''))) else 'N/A' end) AS `Name`,coalesce(`t`.`trmnme`,'N/A') AS `Terminal`,(case when (`l`.`uniqid` is not null) then `l`.`lcnnme` when (`lt`.`lvname` is not null) then `lt`.`lvname` when (`al`.`lvtype` is not null) then `al`.`lvtype` when (`lt`.`isplnd` = 1) then 'Planned Leave' when (`lt`.`isplnd` = 0) then 'Unplanned Leave' else 'N/A' end) AS `Location`,coalesce(`s`.`srtcod`,'N/A') AS `Shift`,`d`.`strtat` AS `Start Time`,`d`.`fnshat` AS `End Time`,(case when (`d`.`isaed` = 1) then 'Yes' else 'No' end) AS `Is Aed`,coalesce(`g`.`srtcod`,'N/A') AS `Group`,`d`.`remark` AS `Remarks` from ((((((((`dtyalc` `d` left join `usrtab` `u` on((`d`.`userid` = `u`.`uniqid`))) left join `lcntab` `l` on((`d`.`lctnid` = `l`.`uniqid`))) left join `termnl` `t` on((`d`.`trmlid` = `t`.`uniqid`))) left join `sfttab` `s` on((`d`.`sftpid` = `s`.`uniqid`))) left join `grptab` `g` on((`d`.`grppid` = `g`.`uniqid`))) left join `leaves` `lv` on(((`lv`.`forusr` = `d`.`userid`) and (`lv`.`lvdate` = `d`.`ondate`) and (`lv`.`deltat` is null)))) left join `alllvs` `al` on(((`al`.`uniqid` = `lv`.`allvid`) and (`al`.`deltat` is null)))) left join `lvtype` `lt` on(((`lt`.`uniqid` = coalesce(`al`.`lvtpid`,`lv`.`levtyp`)) and (`lt`.`deltat` is null)))) where (`d`.`deltat` is null) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;

--
-- Final view structure for view `vw_bag_physical_check_new_archival_report`
--

/*!50001 DROP VIEW IF EXISTS `vw_bag_physical_check_new_archival_report`*/;
/*!50001 SET @saved_cs_client          = @@character_set_client */;
/*!50001 SET @saved_cs_results         = @@character_set_results */;
/*!50001 SET @saved_col_connection     = @@collation_connection */;
/*!50001 SET character_set_client      = utf8mb4 */;
/*!50001 SET character_set_results     = utf8mb4 */;
/*!50001 SET collation_connection      = utf8mb4_0900_ai_ci */;
/*!50001 CREATE ALGORITHM=UNDEFINED */
/*!50013 DEFINER=`root`@`localhost` SQL SECURITY DEFINER */
/*!50001 VIEW `vw_bag_physical_check_new_archival_report` AS select `bp`.`uniqid` AS `report_id`,`bp`.`cretat` AS `Date`,date_format(`ad`.`bstist`,'%Y-%m-%d %H:%i:%s') AS `STD/ETD`,(case when ((`bg`.`inbflt` is null) or (trim(`bg`.`inbflt`) = '')) then 'N/A' else concat(left(replace(`bg`.`inbflt`,' ',''),2),' ',substr(replace(`bg`.`inbflt`,' ',''),3)) end) AS `Inbound Flt. No`,coalesce(`bg`.`inbogn`,'N/A') AS `Inbound Flt. Origin`,coalesce(`al`.`airlin`,'N/A') AS `Airline`,(case when ((`bg`.`flgtno` is null) or (trim(`bg`.`flgtno`) = '')) then 'N/A' else concat(left(replace(`bg`.`flgtno`,' ',''),2),' ',substr(replace(`bg`.`flgtno`,' ',''),3)) end) AS `FlightNo`,coalesce(`bg`.`bagtag`,'') AS `BagTagNo`,coalesce(`bg`.`paxnme`,'') AS `PAXName`,`bg`.`paxseq` AS `Seq No`,`bp`.`iddata` AS `PaxID`,date_format(`bg`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `BagLandedTime`,coalesce((select date_format(min(`s1`.`cretat`),'%Y-%m-%d %H:%i:%s') from `arch_bagsms` `s1` where (`s1`.`bagtag` = `bg`.`uniqid`)),date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s')) AS `InformedAt`,coalesce((select (case when (count(0) > 1) then convert(date_format(max(`s2`.`cretat`),'%Y-%m-%d %H:%i:%s') using utf8mb4) else 'N/A' end) from `arch_bagsms` `s2` where (`s2`.`bagtag` = `bg`.`uniqid`)),'N/A') AS `ReinformedAt`,date_format(`bp`.`cretat`,'%Y-%m-%d %H:%i:%s') AS `PAXReportedAt`,coalesce(`bp`.`cisfnm`,'N/A') AS `CISFEscotedBy`,coalesce(`bp`.`airstf`,'N/A') AS `AirlineEscortedBy`,(case when (`bc`.`uniqid` is not null) then concat(`bc`.`hnddte`,' ',`bc`.`hndtim`) else 'N/A' end) AS `BagClearedAt`,(case when (`uclr`.`uniqid` is not null) then concat(coalesce(`uclr`.`firnme`,''),(case when ((`uclr`.`lstnme` is not null) and (trim(`uclr`.`lstnme`) <> '')) then concat(' ',`uclr`.`lstnme`) else '' end),'(',`uclr`.`usrnme`,')') else 'N/A' end) AS `BagClearedBy`,coalesce((select group_concat(`i1`.`itmfnd` order by `i1`.`uniqid` ASC separator ',') from `arch_bagitm` `i1` where (`i1`.`bagtag` = `bg`.`uniqid`)),'') AS `ItemFound`,coalesce((select group_concat(cast(`i2`.`itmqnt` as char charset utf8mb4) order by `i2`.`uniqid` ASC separator ',') from `arch_bagitm` `i2` where (`i2`.`bagtag` = `bg`.`uniqid`)),'') AS `ItemQuantity`,coalesce((select group_concat(`i3`.`descsn` order by `i3`.`uniqid` ASC separator ',') from `arch_bagitm` `i3` where (`i3`.`bagtag` = `bg`.`uniqid`)),'') AS `ItemDecision`,coalesce(cast(`st`.`stickr` as char charset utf8mb4),'N/A') AS `StickerNo`,coalesce(`bp`.`dectby`,'') AS `DetectedBy`,coalesce(`lc`.`lcnnme`,'') AS `DetectedAtLocation`,coalesce(`tm`.`trmnme`,'') AS `Terminal`,coalesce(`bp`.`descsn`,'N/A') AS `DecisionTaken`,coalesce(`betd`.`etdres`,'OK') AS `ETDResult`,`bp`.`remark` AS `Remark` from (((((((((`arch_bagphy` `bp` left join `arch_bagage` `bg` on((`bg`.`uniqid` = `bp`.`bagtag`))) left join (select `airlin`.`aliata` AS `aliata`,max(`airlin`.`airlin`) AS `airlin` from `airlin` group by `airlin`.`aliata`) `al` on((`al`.`aliata` = substr(trim(`bg`.`flgtno`),1,2)))) left join `arch_bagadb` `ad` on((`ad`.`uniqid` = (select max(`a2`.`uniqid`) from `arch_bagadb` `a2` where (`a2`.`bagtag` = `bg`.`uniqid`))))) left join `arch_bagclr` `bc` on((`bc`.`uniqid` = (select max(`c2`.`uniqid`) from `arch_bagclr` `c2` where (`c2`.`bagtag` = `bg`.`uniqid`))))) left join `usrtab` `uclr` on((`uclr`.`uniqid` = `bc`.`chckby`))) left join `stickr` `st` on((`st`.`uniqid` = `bc`.`stickr`))) left join `lcntab` `lc` on((`lc`.`uniqid` = `bp`.`dectat`))) left join `termnl` `tm` on((`tm`.`uniqid` = `lc`.`trmlid`))) left join `arch_bagetd` `betd` on((`betd`.`uniqid` = (select max(`e2`.`uniqid`) from `arch_bagetd` `e2` where (`e2`.`bagtag` = `bg`.`uniqid`))))) */;
/*!50001 SET character_set_client      = @saved_cs_client */;
/*!50001 SET character_set_results     = @saved_cs_results */;
/*!50001 SET collation_connection      = @saved_col_connection */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:29
