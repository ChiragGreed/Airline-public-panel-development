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
-- Table structure for table `vrdata`
--

DROP TABLE IF EXISTS `vrdata`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `vrdata` (
  `uniqid` bigint unsigned NOT NULL AUTO_INCREMENT,
  `bagtag` bigint unsigned NOT NULL COMMENT 'bagtag',
  `airstf` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'airline staff name',
  `airpon` bigint NOT NULL COMMENT 'Airline staff Phone number',
  `airsgn` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Airline signature url',
  `paxpon` bigint NOT NULL COMMENT 'Passenger Phone number',
  `paxsgn` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Passenger signature url',
  `hndove` tinyint DEFAULT NULL COMMENT 'handover',
  `dispsd` tinyint DEFAULT NULL COMMENT 'disposed',
  `fromml` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Gate initiator email',
  `toemal` varchar(200) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Kiosk Email',
  `chckby` bigint unsigned NOT NULL,
  `usrlcn` bigint unsigned NOT NULL,
  `remark` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci,
  `status` tinyint NOT NULL DEFAULT '1',
  `cretby` bigint unsigned NOT NULL,
  `mdfyby` bigint unsigned NOT NULL,
  `deltat` timestamp NULL DEFAULT NULL,
  `cretat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `mdfyat` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `airsec` json DEFAULT NULL COMMENT 'Json data airline side',
  `inlsec` json DEFAULT NULL COMMENT 'Json data insline side',
  `airuid` bigint NOT NULL COMMENT 'Airline Userid Initiated By',
  `airlcn` bigint NOT NULL COMMENT 'Airline Location Id ',
  `consnt` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `consn1` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `consn2` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bclear` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `hndovr` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `dispos` tinyint NOT NULL DEFAULT '0' COMMENT '0=>no,1=>yes',
  `sigure` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'passenger signature',
  `archive_cycle` int DEFAULT '0',
  `starat` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `conect` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `approv` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `aprovd` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ended` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`uniqid`),
  KEY `vrdata_cretby_foreign` (`cretby`),
  KEY `vrdata_mdfyby_foreign` (`mdfyby`),
  KEY `vrdata_bagtag_foreign` (`bagtag`),
  KEY `vrdata_chckby_foreign` (`chckby`),
  KEY `vrdata_usrlcn_foreign` (`usrlcn`),
  CONSTRAINT `vrdata_bagtag_foreign` FOREIGN KEY (`bagtag`) REFERENCES `bagage` (`uniqid`),
  CONSTRAINT `vrdata_chckby_foreign` FOREIGN KEY (`chckby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `vrdata_cretby_foreign` FOREIGN KEY (`cretby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `vrdata_mdfyby_foreign` FOREIGN KEY (`mdfyby`) REFERENCES `usrtab` (`uniqid`),
  CONSTRAINT `vrdata_usrlcn_foreign` FOREIGN KEY (`usrlcn`) REFERENCES `lcntab` (`uniqid`)
) ENGINE=InnoDB AUTO_INCREMENT=165232 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-10-30 13:20:21
