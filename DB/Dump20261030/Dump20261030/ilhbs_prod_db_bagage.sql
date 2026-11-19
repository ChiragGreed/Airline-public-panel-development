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
-- Table structure for table `bagage`
--

DROP TABLE IF EXISTS `bagage`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `bagage` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `srtbag` varchar(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bagtag` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `paxnme` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `paxseq` int NOT NULL,
  `paxsec` int NOT NULL,
  `bagsta` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `flgtno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Flight number',
  `flgtdt` date NOT NULL COMMENT 'Flight Date',
  `fltdep` timestamp NULL DEFAULT NULL,
  `paxdsn` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `inbflt` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Inbound Flight Number',
  `inbdte` date DEFAULT NULL COMMENT 'Inbound Flight Date',
  `inbogn` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Inbound Flight Origin',
  `outflt` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Outbound Flight Number',
  `outdte` date DEFAULT NULL COMMENT 'Outbound Flight Date',
  `outdst` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Outbound Flight detination',
  `uldnum` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Unload Number',
  `loadtm` timestamp NULL DEFAULT NULL COMMENT 'Load Time',
  `trnstm` timestamp NULL DEFAULT NULL COMMENT 'Transaction Time',
  `remark` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL,
  `airstf` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `fltvia` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'flightVIA',
  `seatno` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'seatno',
  `stickr` bigint DEFAULT NULL,
  `locatn` bigint NOT NULL,
  `status` tinyint unsigned NOT NULL DEFAULT '0',
  `cretby` bigint unsigned NOT NULL DEFAULT '1',
  `mdfyby` bigint unsigned NOT NULL DEFAULT '1',
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `unresl` tinyint NOT NULL DEFAULT '0' COMMENT 'is unresolved',
  `hnwopc` tinyint NOT NULL DEFAULT '0' COMMENT 'is handedover without physical check',
  `bagunq` varchar(255) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'baguniqid',
  `susitm` bigint unsigned DEFAULT NULL,
  `alowvr` tinyint NOT NULL DEFAULT '0' COMMENT 'allowed for virtual reunion',
  `isthrt` tinyint NOT NULL DEFAULT '0' COMMENT 'Is conform threat',
  `isrush` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `comail` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `archive_cycle` int DEFAULT '0',
  PRIMARY KEY (`uniqid`),
  UNIQUE KEY `bagage_bagunq_unique` (`bagunq`),
  KEY `bagage_cretby_foreign_idx` (`cretby`),
  KEY `bagage_mbfyby_foreign_idx` (`mdfyby`),
  KEY `bagage_susitm_foreign` (`susitm`),
  CONSTRAINT `bagage_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `bagage_mbfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `bagage_susitm_foreign` FOREIGN KEY (`susitm`) REFERENCES `dgcatg` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=3286646 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:19:48
